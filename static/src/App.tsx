import { useEffect, useState } from 'react';
import { AppProviders, ThemeIcon } from '@/components/providers/AppProviders';
import { ThemeToggleButton } from '@/components/providers/ThemeToggleButton';
import { ConverterForm } from '@/components/converter/ConverterForm';
import { DEFAULT_SETTINGS, type PublicSettings, type ThemeMode } from '@/lib/config';
import { hexToRgbTriplet, shade } from '@/lib/color';

const SETTINGS_KEY = '8up.settings';

function loadSettings(): PublicSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PublicSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        crossing_presets: Array.isArray(parsed.crossing_presets)
          ? parsed.crossing_presets.filter((x): x is string => typeof x === 'string')
          : DEFAULT_SETTINGS.crossing_presets,
      };
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_SETTINGS;
}

function applyBrand(hex: string): void {
  const color = hexToRgbTriplet(hex) ? hex : DEFAULT_SETTINGS.brand_color;
  const triplet = hexToRgbTriplet(color) ?? '5, 150, 105';
  const root = document.documentElement;
  root.style.setProperty('--primary', color);
  root.style.setProperty('--primary-rgb', triplet);
  root.style.setProperty('--primary-hover', `${shade(color, -0.12)}dd`);
}

function SettingsPanel({
  settings,
  onSave,
  onClose,
}: {
  settings: PublicSettings;
  onSave: (next: PublicSettings) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(settings.site_title);
  const [tagline, setTagline] = useState(settings.site_tagline);
  const [footer, setFooter] = useState(settings.footer_text);
  const [color, setColor] = useState(settings.brand_color);
  const [presets, setPresets] = useState(settings.crossing_presets.join('\n'));

  return (
    <div className="card mt-4">
      <div className="card-header d-flex justify-content-between align-items-center">
        <span><i className="bi bi-palette me-2" aria-hidden="true" />Local settings (saved in this browser)</span>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onClose}>Close</button>
      </div>
      <div className="card-body">
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="sTitle">Site title</label>
            <input id="sTitle" className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="sColor">Brand colour</label>
            <input id="sColor" type="color" className="form-control form-control-color" value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="sTagline">Tagline</label>
            <input id="sTagline" className="form-control" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="sFooter">Footer</label>
            <input id="sFooter" className="form-control" value={footer} onChange={(e) => setFooter(e.target.value)} />
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="sPresets">Crossing presets (one per line)</label>
            <textarea id="sPresets" className="form-control" rows={6} value={presets} onChange={(e) => setPresets(e.target.value)} />
          </div>
        </div>
        <div className="mt-3 d-flex gap-2">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              const next: PublicSettings = {
                site_title: title.trim() || DEFAULT_SETTINGS.site_title,
                site_tagline: tagline.trim(),
                footer_text: footer.trim(),
                brand_color: color,
                crossing_presets: presets.split('\n').map((l) => l.trim()).filter(Boolean),
              };
              try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
              onSave(next);
              onClose();
            }}
          >
            Save settings
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm"
            onClick={() => {
              try { window.localStorage.removeItem(SETTINGS_KEY); } catch { /* ignore */ }
              onSave(DEFAULT_SETTINGS);
              onClose();
            }}
          >
            Reset to defaults
          </button>
        </div>
      </div>
    </div>
  );
}

function Shell() {
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    const s = loadSettings();
    setSettings(s);
    applyBrand(s.brand_color);
  }, []);

  const save = (next: PublicSettings) => {
    setSettings(next);
    applyBrand(next.brand_color);
  };

  return (
    <AppProviders initialTheme={'light' as ThemeMode} canPersist={false}>
      <header className="public-topbar">
        <div className="brand-logo-slot">
          <img src="./logo.svg" alt="8Up logo" className="brand-logo" />
        </div>
        <div className="brand">
          <div className="brand-lockup">
            <div className="brand-line">
              <span className="brand-name">{settings.site_title}</span>
              <span className="brand-tagline">ID Card Print</span>
            </div>
            <span className="brand-subtitle">Print-ready PDF &amp; Word sheets · 100% local in your browser</span>
          </div>
        </div>
        <div className="nav-actions">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary settings-toggle"
            onClick={() => setShowSettings((v) => !v)}
            title="Local settings"
            aria-label="Local settings"
          >
            <i className="bi bi-gear" aria-hidden="true" /><span className="settings-label">Settings</span>
          </button>
          <ThemeToggleButton id="publicThemeToggle" icon={<ThemeIcon which="public" />} />
        </div>
      </header>

      <div className="public-main">
        <ConverterForm presets={settings.crossing_presets} />

        {showSettings && (
          <SettingsPanel settings={settings} onSave={save} onClose={() => setShowSettings(false)} />
        )}
      </div>

      <footer className="public-footer">{settings.footer_text}</footer>
    </AppProviders>
  );
}

export default Shell;
