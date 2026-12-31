'use client';

import { useCallback, useState } from 'react';
import { ImageSlot } from './ImageSlot';
import { CropperModal } from './CropperModal';
import {
  CrossingControls,
  selectedCrossingText,
  type CrossingState,
} from './CrossingControls';
import { useToast } from '@/components/providers/ToastProvider';
import { useLoading } from '@/components/providers/LoadingProvider';
import { generateInBrowser } from '@/lib/generate';
import type { GenerateKind } from '@/lib/config';

type Side = 'front' | 'back';

interface ResultBlobs {
  docx?: Blob;
  pdf?: Blob;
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

/** Native export bridge exposed by the Android WebView shell. */
interface AndroidExportBridge {
  saveBase64(name: string, mime: string, base64: string): void;
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const comma = dataUrl.indexOf(',');
      resolve(comma >= 0 ? dataUrl.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsDataURL(blob);
  });
}

/** Saves a generated Blob locally: native share/save on Android, else browser download. */
function triggerDownload(blob: Blob, filename: string): void {
  const bridge = (window as unknown as { AndroidExport?: AndroidExportBridge }).AndroidExport;
  if (bridge) {
    void readBlobAsBase64(blob)
      .then((base64) => bridge.saveBase64(filename, blob.type || 'application/octet-stream', base64))
      .catch(() => {
        /* fall back to the <a download> path below */
        downloadViaAnchor(blob, filename);
      });
    return;
  }
  downloadViaAnchor(blob, filename);
}

function downloadViaAnchor(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function safeName(title: string): string {
  return title.replace(/[^\w\s-]/g, '').trim().slice(0, 50).replace(/\s+/g, '-').toLowerCase() || '8up';
}

export function ConverterForm({
  presets,
  disabled = false,
}: {
  presets: string[];
  disabled?: boolean;
}) {
  const { showToast } = useToast();
  const { showLoading, hideLoading } = useLoading();

  const [images, setImages] = useState<Record<Side, string | null>>({
    front: null,
    back: null,
  });
  const [autoCrop, setAutoCrop] = useState(false);
  const [enhance, setEnhance] = useState(false);
  const [copies, setCopies] = useState(1);
  const [cropSide, setCropSide] = useState<Side | null>(null);
  const [result, setResult] = useState<ResultBlobs | null>(null);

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
      // Yield a frame so the loading indicator paints before heavy Canvas work.
      await new Promise((r) => window.setTimeout(r, 30));

      try {
        const out = await generateInBrowser({
          frontImage: images.front,
          backImage: images.back,
          generate: type,
          autoCrop,
          enhance,
          crossingEnabled: crossing.enabled,
          crossingText,
          crossingSize: crossing.size,
          crossingOpacity: crossing.opacity,
          crossingBold: crossing.bold,
          copies,
        });

        hideLoading();
        showToast(out.message, 'success');
        setResult({ docx: out.docxBlob, pdf: out.pdfBlob });

        const base = safeName(`8up-${new Date().toISOString().slice(0, 10)}`);
        if (out.pdfBlob) window.setTimeout(() => triggerDownload(out.pdfBlob!, `${base}.pdf`), 350);
        if (out.docxBlob) window.setTimeout(() => triggerDownload(out.docxBlob!, `${base}.docx`), 700);
      } catch (err) {
        hideLoading();
        showToast(err instanceof Error ? err.message : 'Could not generate files.', 'danger');
      }
    },
    [images, crossing, autoCrop, enhance, copies, showToast, showLoading, hideLoading],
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
            {result.pdf && (
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={() => triggerDownload(result.pdf!, `${safeName('8up')}.pdf`)}
              >
                <i className="bi bi-file-earmark-pdf me-1" aria-hidden="true" /> PDF
              </button>
            )}
            {result.docx && (
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={() => triggerDownload(result.docx!, `${safeName('8up')}.docx`)}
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
