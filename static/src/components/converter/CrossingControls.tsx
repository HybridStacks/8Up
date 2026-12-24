'use client';

import { useState } from 'react';

export interface CrossingState {
  enabled: boolean;
  preset: string;
  customText: string;
  size: number;
  opacity: number;
  bold: boolean;
}

/** The live text to burn into the document, or '' when crossing is off. */
export function selectedCrossingText(state: CrossingState): string {
  if (!state.enabled) return '';
  const value = state.preset === '__custom__' ? state.customText : state.preset;
  return (value || '').trim();
}

/**
 * Crossing controls rendered as buttons for the options bar: the toggle pill,
 * the two appearance sliders, and the button that opens the text panel. The
 * panel drops onto its own full-width row underneath the bar.
 */
export function CrossingControls({
  state,
  presets,
  onChange,
}: {
  state: CrossingState;
  presets: string[];
  onChange: (next: CrossingState) => void;
}) {
  const [textOpen, setTextOpen] = useState(false);
  const set = (patch: Partial<CrossingState>) => onChange({ ...state, ...patch });
  const isCustom = state.preset === '__custom__';
  const chosen = isCustom ? state.customText || 'Custom text…' : state.preset || 'None chosen';

  return (
    <>
      <button
        type="button"
        id="chkCrossing"
        className={`opt-toggle${state.enabled ? ' is-on' : ''}`}
        aria-pressed={state.enabled}
        title={state.enabled ? 'Click to turn crossing off' : 'Click to turn crossing on'}
        onClick={() => set({ enabled: !state.enabled })}
      >
        <i className="bi bi-shield-check" aria-hidden="true" />
        <span className="opt-label">Cross ID Card</span>
        <small>Word/PDF only; uploads stay clean</small>
      </button>

      <div className="crossing-slider" title={state.enabled ? '' : 'Turn on Cross ID Card first'}>
        <label className="opt-label" htmlFor="crossingSizeRange">
          Size
        </label>
        <span className="opt-value">{state.size}%</span>
        <input
          type="range"
          className="form-range"
          id="crossingSizeRange"
          min={60}
          max={200}
          step={10}
          value={state.size}
          disabled={!state.enabled}
          onChange={(e) => set({ size: Number(e.target.value) })}
        />
      </div>

      <div className="crossing-slider" title={state.enabled ? '' : 'Turn on Cross ID Card first'}>
        <label className="opt-label" htmlFor="crossingOpacityRange">
          Transparency
        </label>
        <span className="opt-value">{state.opacity}% visible</span>
        <input
          type="range"
          className="form-range"
          id="crossingOpacityRange"
          min={10}
          max={100}
          step={5}
          value={state.opacity}
          disabled={!state.enabled}
          onChange={(e) => set({ opacity: Number(e.target.value) })}
        />
      </div>

      <button
        type="button"
        className="opt-toggle"
        aria-expanded={textOpen}
        onClick={() => setTextOpen((open) => !open)}
      >
        <i className="bi bi-fonts" aria-hidden="true" />
        <span className="opt-label">Crossing Text</span>
        <small>{chosen}</small>
      </button>

      <div className={`crossing-panel${textOpen ? '' : ' d-none'}`}>
        <select
          className="form-select form-select-sm"
          id="crossingPreset"
          value={state.preset}
          onChange={(e) => set({ preset: e.target.value })}
        >
          <option value="">Choose crossing text…</option>
          {presets.map((preset) => (
            <option key={preset} value={preset}>
              {preset}
            </option>
          ))}
          <option value="__custom__">Custom text…</option>
        </select>

        {isCustom && (
          <input
            type="text"
            className="form-control form-control-sm"
            id="customCrossingText"
            maxLength={150}
            placeholder="Enter custom crossing text"
            autoComplete="off"
            value={state.customText}
            onChange={(e) => set({ customText: e.target.value })}
          />
        )}

        <div className="form-check">
          <input
            className="form-check-input"
            type="checkbox"
            id="crossingBold"
            checked={state.bold}
            onChange={(e) => set({ bold: e.target.checked })}
          />
          <label className="form-check-label" htmlFor="crossingBold">
            Bold crossing text
          </label>
        </div>
      </div>
    </>
  );
}
