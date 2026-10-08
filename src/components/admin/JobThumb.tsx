'use client';

import { useState } from 'react';

type JobImageSize = 'thumb' | 'image';

interface JobImageProps {
  publicId: string;
  side?: 'front' | 'back';
  size?: JobImageSize;
  /** False when the job produced no artifact on disk, so we render a placeholder. */
  ready: boolean;
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
}

/**
 * Renders a job image or a matching placeholder. Failed/half-finished jobs have
 * no artifact on disk, so requesting one 404s and the browser paints a broken-
 * image icon; this never lets that happen (also covers files deleted later).
 */
export function JobImage({
  publicId,
  side = 'front',
  size = 'thumb',
  ready,
  className,
  style,
  alt = '',
}: JobImageProps) {
  const [failed, setFailed] = useState(false);

  if (!ready || failed) {
    return (
      <span
        className={
          size === 'thumb'
            ? 'thumb-xs thumb-missing'
            : 'job-image-placeholder d-flex align-items-center justify-content-center'
        }
        style={size === 'thumb' ? undefined : style}
        title="No image available"
        role="img"
        aria-label="No image available"
      >
        <i className="bi bi-image" aria-hidden="true" />
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/${size}/${publicId}/${side}`}
      alt={alt}
      className={className}
      style={style}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}