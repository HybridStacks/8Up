'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImageSlot } from './ImageSlot';
import { CropperModal } from './CropperModal';
import {
  CrossingControls,
  selectedCrossingText,
  type CrossingState,
} from './CrossingControls';
import { useToast } from '@/components/providers/ToastProvider';
import { useLoading } from '@/components/providers/LoadingProvider';
import type { GenerateKind } from '@/lib/config';

type Side = 'front' | 'back';

interface ResultLinks {
  docxUrl?: string;
  pdfUrl?: string;
  pdfPreviewUrl?: string;
}

/** 90° clockwise rotate on a canvas — port of rotateImage() from index.php. */
async function rotateDataUrl(dataUrl: string): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();

  const canvas = document.createElement('canvas');
  canvas.width = img.height;
  canvas.height = img.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((90 * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);

  return canvas.toDataURL('image/jpeg', 1.0);
}

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

/**
 * Saves one generated artifact. The download endpoints send
 * Content-Disposition: attachment, so a plain anchor click saves the file.
 */
function triggerDownload(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = '';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function ConverterForm({
  presets,
  disabled = false,
  initialTitle,
  showTitleField = false,
  isAuthenticated = false,
}: {
  presets: string[];
  disabled?: boolean;
  initialTitle?: string;
  showTitleField?: boolean;
  isAuthenticated?: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { showLoading, hideLoading } = useLoading();

  const [images, setImages] = useState<Record<Side, string | null>>({
    front: null,
    back: null,
  });
  const [autoCrop, setAutoCrop] = useState(false);
  const [enhance, setEnhance] = useState(false);
  const [copies, setCopies] = useState(1);
  const [jobTitle, setJobTitle] = useState(initialTitle ?? '');
  const [cropSide, setCropSide] = useState<Side | null>(null);
  const [result, setResult] = useState<ResultLinks | null>(null);

  const [crossing, setCrossing] = useState<CrossingState>({
    enabled: false,
    preset: '',
    customText: '',
    size: 100,
    opacity: 50,
    bold: false,
  });

  // The original pre-selects the first preset as soon as the switch is on.
  const toggleCrossing = (next: CrossingState) => {
    if (next.enabled && !next.preset) {
      next = { ...next, preset: presets[0] ?? '' };
    }
    setCrossing(next);
    setResult(null);
  };

  const onFile = useCallback(
    (side: Side) => async (file: File) => {
      if (!file.type.startsWith('image/')) {
        showToast('Please select a valid image file.', 'danger');
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        showToast(
          `That image is ${(file.size / 1024 / 1024).toFixed(1)}MB. The limit is 12MB.`,
          'danger',
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        setImages((prev) => ({ ...prev, [side]: String(reader.result) }));
        setResult(null);
      };
      reader.onerror = () => showToast('Could not read that file.', 'danger');
      reader.readAsDataURL(file);
    },
    [showToast],
  );

  const rotate = useCallback(
    async (side: Side) => {
      const current = images[side];
      if (!current) return;
      try {
        const next = await rotateDataUrl(current);
        setImages((prev) => ({ ...prev, [side]: next }));
        setResult(null);
        showToast('Image rotated.', 'success');
      } catch {
        showToast('Could not rotate that image.', 'danger');
      }
    },
    [images, showToast],
  );

  const generate = useCallback(
    async (type: GenerateKind) => {
      if (!images.front && !images.back) {
        showToast('Please upload at least one image.', 'warning');
        return;
      }

      const crossingText = selectedCrossingText(crossing);
      if (crossing.enabled && !crossingText) {
        showToast('Please choose a crossing text or enter custom text.', 'warning');
        document.getElementById(
          crossing.preset === '__custom__' ? 'customCrossingText' : 'crossingPreset',
        )?.focus();
        return;
      }

      showLoading('Generating files…');

      // Public visitors get an auto-titled job; staff may name their own.
      const title =
        jobTitle.trim() ||
        (isAuthenticated
          ? `Job — ${new Date().toLocaleString()}`
          : `Public Job — ${new Date().toLocaleString()}`);

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 120_000);

      try {
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            job_title: title,
            front_image: images.front,
            back_image: images.back,
            generate: type,
            auto_crop: autoCrop,
            enhance,
            crossing_enabled: crossing.enabled,
            crossing_text: crossingText,
            crossing_size: crossing.size,
            crossing_opacity: crossing.opacity,
            crossing_bold: crossing.bold,
            copies,
          }),
        });

        hideLoading();

        if (!res.ok && res.status >= 500) {
          showToast('Server error. Please try again.', 'danger');
          return;
        }

        const payload = (await res.json()) as {
          success: boolean;
          message: string;
          docx_url?: string;
          pdf_url?: string;
          pdf_preview_url?: string;
        };

        if (!payload.success) {
          showToast(payload.message, 'danger');
          return;
        }

        showToast(payload.message, 'success');
        setResult({
          docxUrl: payload.docx_url,
          pdfUrl: payload.pdf_url,
          pdfPreviewUrl: payload.pdf_preview_url,
        });

        // Auto-download whatever was just generated, staggered so browsers that
        // block multiple simultaneous downloads still save both files.
        const produced = [payload.docx_url, payload.pdf_url].filter(
          (url): url is string => Boolean(url),
        );
        produced.forEach((url, i) => {
          window.setTimeout(() => triggerDownload(url), 350 * (i + 1));
        });

        if (isAuthenticated) router.refresh();
      } catch (err) {
        hideLoading();
        showToast(
          err instanceof DOMException && err.name === 'AbortError'
            ? 'The request timed out. Try smaller images.'
            : 'Could not reach the server. Check your connection.',
          'danger',
        );
      } finally {
        window.clearTimeout(timeout);
      }
    },
    [images, crossing, autoCrop, enhance, copies, jobTitle, isAuthenticated, showToast, showLoading, hideLoading, router],
  );

  const setCopiesClamped = (value: number) => {
    if (!Number.isFinite(value)) return;
    setCopies(Math.min(50, Math.max(1, Math.round(value))));
    setResult(null);
  };

  const hasImages = Boolean(images.front || images.back);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void generate('both');
      }}
    >
      {disabled && (
        <div className="alert alert-warning">
          <i className="bi bi-pause-circle me-2" aria-hidden="true" />
          Public uploads are paused. Please contact an administrator.
        </div>
      )}

      <div className="row g-4 mb-3">
        <div className="col-md-6 animate-in animate-delay-2">
          <ImageSlot
            side="front"
            label="Front Side"
            icon="bi-image"
            image={images.front}
            crossing={crossing}
            onFile={onFile('front')}
            onRemove={() => setImages((p) => ({ ...p, front: null }))}
            onCrop={() => setCropSide('front')}
            onRotate={() => void rotate('front')}
          />
        </div>

        <div className="col-md-6 animate-in animate-delay-3">
          <ImageSlot
            side="back"
            label="Back Side"
            icon="bi-image"
            image={images.back}
            crossing={crossing}
            onFile={onFile('back')}
            onRemove={() => setImages((p) => ({ ...p, back: null }))}
            onCrop={() => setCropSide('back')}
            onRotate={() => void rotate('back')}
          />
        </div>
      </div>

      <div className="row mb-3 controls-row">
        <div className="col-md-6">
          <div className="opt-bar animate-in animate-delay-4">
            <button
              type="button"
              className={`opt-toggle${autoCrop ? ' is-on' : ''}`}
              aria-pressed={autoCrop}
              title={autoCrop ? 'Click to turn auto crop off' : 'Click to turn auto crop on'}
              onClick={() => { setAutoCrop((v) => !v); setResult(null); }}
            >
              <i className="bi bi-crop" aria-hidden="true" />
              <span className="opt-label">Auto Edge Crop</span>
              <small>Trim empty borders</small>
            </button>

            <button
              type="button"
              className={`opt-toggle${enhance ? ' is-on' : ''}`}
              aria-pressed={enhance}
              title={enhance ? 'Click to turn enhance off' : 'Click to turn enhance on'}
              onClick={() => { setEnhance((v) => !v); setResult(null); }}
            >
              <i className="bi bi-magic" aria-hidden="true" />
              <span className="opt-label">Magic Enhance</span>
              <small>Boost contrast &amp; sharpen</small>
            </button>

            <CrossingControls state={crossing} presets={presets} onChange={toggleCrossing} />
          </div>
        </div>

        <div className="col-md-6">
          <div className="opt-actions animate-in animate-delay-4">
            <div className="copies-picker">
              <div className="copies-picker-head">
                <i className="bi bi-files" aria-hidden="true" />
                <span className="opt-label">Copies</span>
                <small>{copies} {copies === 1 ? 'card' : 'cards'} · front + back</small>
              </div>
              <div className="copies-stepper" role="group" aria-label="Number of copies">
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Decrease copies"
                  disabled={copies <= 1}
                  onClick={() => setCopiesClamped(copies - 1)}
                >
                  <i className="bi bi-dash-lg" aria-hidden="true" />
                </button>
                <input
                  type="number"
                  className="stepper-input"
                  min={1}
                  max={50}
                  value={copies}
                  aria-label="Copies"
                  onChange={(e) => setCopiesClamped(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="stepper-btn"
                  aria-label="Increase copies"
                  disabled={copies >= 50}
                  onClick={() => setCopiesClamped(copies + 1)}
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="generate-buttons">
              <button
                type="button"
                className="btn btn-primary btn-generate"
                disabled={!hasImages || disabled}
                onClick={() => void generate('pdf')}
              >
                <i className="bi bi-file-earmark-pdf" aria-hidden="true" />
                <span>Generate &amp; Download PDF</span>
                <small>auto-saved</small>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-generate"
                disabled={!hasImages || disabled}
                onClick={() => void generate('docx')}
              >
                <i className="bi bi-file-earmark-word" aria-hidden="true" />
                <span>Generate &amp; Download Word</span>
                <small>auto-saved</small>
              </button>
            </div>
          </div>
        </div>
      </div>

      {result && (
        <div className="generate-result animate-in" role="status">
          <div className="generate-result-text">
            <i className="bi bi-check-circle-fill me-2" aria-hidden="true" />
            Ready — download again if needed:
          </div>
          <div className="generate-result-actions">
            {result.pdfUrl && (
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={() => triggerDownload(result.pdfUrl!)}
              >
                <i className="bi bi-file-earmark-pdf me-1" aria-hidden="true" /> PDF
              </button>
            )}
            {result.docxUrl && (
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={() => triggerDownload(result.docxUrl!)}
              >
                <i className="bi bi-file-earmark-word me-1" aria-hidden="true" /> Word
              </button>
            )}
          </div>
        </div>
      )}

      <CropperModal
        open={cropSide !== null}
        side={cropSide}
        image={cropSide ? images[cropSide] : null}
        onCancel={() => setCropSide(null)}
        onApply={(dataUrl) => {
          if (cropSide) setImages((prev) => ({ ...prev, [cropSide]: dataUrl }));
          setCropSide(null);
        }}
      />
    </form>
  );
}
