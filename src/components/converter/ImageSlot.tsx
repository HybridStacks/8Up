'use client';

import { DropZone } from './DropZone';
import { selectedCrossingText, type CrossingState } from './CrossingControls';

/**
 * One upload column. Mirrors the original markup exactly: the drop zone and the
 * .image-preview-card swap places, and the crossing preview is an absolutely
 * positioned overlay driven by CSS custom properties.
 */
export function ImageSlot({
  side,
  label,
  icon,
  image,
  crossing,
  onFile,
  onRemove,
  onCrop,
  onRotate,
}: {
  side: 'front' | 'back';
  label: string;
  icon: string;
  image: string | null;
  crossing: CrossingState;
  onFile: (file: File) => void;
  onRemove: () => void;
  onCrop: () => void;
  onRotate: () => void;
}) {
  const crossingText = selectedCrossingText(crossing);

  return (
    <div className="card h-100">
      <div className="card-header">
        <i className={`bi ${icon} me-2`} aria-hidden="true" />
        {label}
      </div>
      <div className="card-body">
        {image ? (
          <div className="image-preview-card">
            <img id={`${side}PreviewImg`} src={image} alt={`${label} preview`} />

            <div
              className={`crossing-preview${crossingText ? ' show' : ''}${crossing.bold ? ' bold' : ''}`}
              aria-hidden="true"
              style={
                {
                  '--crossing-scale': crossing.size / 100,
                  '--crossing-opacity': crossing.opacity / 100,
                } as React.CSSProperties
              }
            >
              <span>{crossingText}</span>
            </div>

            <div className="preview-actions">
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={onCrop}>
                <i className="bi bi-crop" aria-hidden="true" /> Crop
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={onRotate}
              >
                <i className="bi bi-arrow-clockwise" aria-hidden="true" /> Rotate
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={onRemove}
                aria-label={`Remove ${label.toLowerCase()} image`}
              >
                <i className="bi bi-trash" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <DropZone onFile={onFile} />
        )}
      </div>
    </div>
  );
}
