'use client';

import { useEffect, useRef } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { useToast } from '@/components/providers/ToastProvider';

/**
 * Port of #cropperModal from the original. Same instance options
 * (aspectRatio: NaN, viewMode: 1, responsive: true), same 3000px output cap,
 * same JPEG q1.0 export, and the same -90/+90 rotate buttons in the footer.
 */
export function CropperModal({
  open,
  side,
  image,
  onCancel,
  onApply,
}: {
  open: boolean;
  side: 'front' | 'back' | null;
  image: string | null;
  onCancel: () => void;
  onApply: (dataUrl: string) => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!open || !imgRef.current || !image) return;

    // The element must be in the document and laid out before Cropper attaches.
    const instance = new Cropper(imgRef.current, {
      aspectRatio: NaN,
      viewMode: 1,
      responsive: true,
      background: false,
    });
    cropperRef.current = instance;

    return () => {
      instance.destroy();
      cropperRef.current = null;
    };
  }, [open, image]);

  // Escape to cancel, matching the Bootstrap modal behaviour it replaces.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onCancel]);

  if (!open) return null;

  const apply = () => {
    const instance = cropperRef.current;
    if (!instance) return;
    const canvas = instance.getCroppedCanvas({
      maxWidth: 3000,
      maxHeight: 3000,
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
    });
    if (!canvas) {
      showToast('Could not read the crop selection.', 'danger');
      return;
    }
    onApply(canvas.toDataURL('image/jpeg', 1.0));
    showToast('Image cropped!', 'success');
  };

  return (
    <div
      className="cropper-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crop and adjust"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="cropper-modal-panel">
        <div className="cropper-modal-head">
          <h5>
            <i className="bi bi-crop" aria-hidden="true" />
            Crop &amp; Adjust
            {side && <span className="badge text-bg-secondary ms-2">{side}</span>}
          </h5>
          <button type="button" className="btn-close" onClick={onCancel} aria-label="Close" />
        </div>

        <div className="cropper-modal-body">
          <div className="cropper-stage">
            {/* Cropper replaces this node with its own wrapper. */}
            <img ref={imgRef} src={image ?? ''} alt="Crop source" />
          </div>
        </div>

        <div className="cropper-modal-foot">
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() => cropperRef.current?.rotate(-90)}
          >
            <i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> -90°
          </button>
          <button
            type="button"
            className="btn btn-outline-primary"
            onClick={() => cropperRef.current?.rotate(90)}
          >
            <i className="bi bi-arrow-clockwise" aria-hidden="true" /> +90°
          </button>
          <button type="button" className="btn btn-primary" onClick={apply}>
            <i className="bi bi-check-lg me-1" aria-hidden="true" />
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}
