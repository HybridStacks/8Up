'use client';

import { useCallback, useRef, useState, type DragEvent } from 'react';

/**
 * Port of initDropZone() from the original app.js: click opens the picker,
 * dragover highlights, drop assigns the file. Uses a ref to the input so the
 * same node the browser dropped onto is handed back to the change handler.
 */
export function DropZone({
  onFile,
  disabled = false,
}: {
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const accept = useCallback(
    (file: File | undefined) => {
      if (!file || disabled) return;
      onFile(file);
    },
    [onFile, disabled],
  );

  const onDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        // Assign via DataTransfer so the native input reflects the drop, then
        // let the change handler run through the same path as a click.
        try {
          const dt = new DataTransfer();
          dt.items.add(file);
          if (inputRef.current) {
            inputRef.current.files = dt.files;
            inputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
            return;
          }
        } catch {
          /* fall through to the direct callback */
        }
        accept(file);
      }
    },
    [accept],
  );

  return (
    <div
      className={`drop-zone${dragOver ? ' drag-over' : ''}`}
      onClick={() => !disabled && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!disabled) setDragOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOver(false);
      }}
      onDrop={onDrop}
      role="button"
      tabIndex={0}
      aria-label="Upload image"
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (!disabled) inputRef.current?.click();
        }
      }}
      style={disabled ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
    >
      <i className="bi bi-cloud-arrow-up" aria-hidden="true" />
      <p>
        Drag &amp; drop or <span className="browse-link">browse</span>
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="d-none"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          accept(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
