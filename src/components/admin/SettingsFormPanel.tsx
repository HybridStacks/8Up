'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ColorSwatches } from '@/components/ui/StatCard';
import { useToast } from '@/components/providers/ToastProvider';
import { useLoading } from '@/components/providers/LoadingProvider';

export interface SettingsForm {
  site_title: string;
  site_tagline: string;
  meta_description: string;
  brand_color: string;
  footer_text: string;
  login_path: string;
  allow_public_uploads: string;
  crossing_presets: string;
  /** Newly picked file, as a data URL. Empty when the stored logo is unchanged. */
  logo_data_url: string;
  /** Current stored logo, as a URL. Display only, never submitted. */
  logo_preview_url: string;
  /** True once the user clicks "Remove logo". */
  logo_remove: boolean;
}

export function SettingsFormPanel({ initial }: { initial: SettingsForm }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { showLoading, hideLoading } = useLoading();
  const [form, setForm] = useState<SettingsForm>(initial);

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const pickLogo = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file.', 'danger');
      return;
    }
    if (file.size > 512 * 1024) {
      showToast('Logo must be under 512KB.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, logo_data_url: String(reader.result), logo_remove: false }));
    reader.readAsDataURL(file);
  };

  /**
   * The stored logo arrives as a URL, but the API only accepts a fresh base64
   * data URL (and a blank string to clear it). Submitting the URL verbatim
   * would make every save fail with 400, so only send the field when it
   * actually changed.
   */
  const buildPayload = (): Record<string, unknown> => {
    const { logo_preview_url: _preview, logo_remove: remove, logo_data_url, ...rest } = form;
    const payload: Record<string, unknown> = { ...rest };
    if (remove) payload.logo_data_url = '';
    else if (logo_data_url) payload.logo_data_url = logo_data_url;
    return payload;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    showLoading('Saving settings\u2026');
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      });
      const payload = (await res.json()) as {
        success: boolean;
        message: string;
        settings?: { logo_path?: string };
      };
      hideLoading();

      if (!payload.success) {
        showToast(payload.message, 'danger');
        return;
      }
      showToast(payload.message, 'success');

      // Adopt the server's logo so the preview survives router.refresh(),
      // which does not re-run useState initialisers.
      const logoPath = payload.settings?.logo_path ?? '';
      setForm((f) => ({
        ...f,
        logo_data_url: '',
        logo_remove: false,
        logo_preview_url: logoPath ? `/api/brand/logo?v=${encodeURIComponent(logoPath)}` : '',
      }));
      router.refresh();
    } catch {
      hideLoading();
      showToast('Could not save settings.', 'danger');
    }
  };

  const presetLines = form.crossing_presets.split('\n').filter(Boolean);

  return (
    <form onSubmit={save}>
      <div className="settings-grid">
        <div className="card">
          <div className="card-header">
            <i className="bi bi-window me-2" aria-hidden="true" />
            Branding
          </div>
          <div className="card-body">
            <div className="mb-3">
              <label className="form-label" htmlFor="site_title">
                Site title
              </label>
              <input
                id="site_title"
                className="form-control"
                maxLength={60}
                value={form.site_title}
                onChange={(e) => set('site_title', e.target.value)}
              />
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="site_tagline">
                Tagline
              </label>
              <input
                id="site_tagline"
                className="form-control"
                maxLength={120}
                value={form.site_tagline}
                onChange={(e) => set('site_tagline', e.target.value)}
              />
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="meta_description">
                Meta description
              </label>
              <textarea
                id="meta_description"
                className="form-control"
                rows={3}
                maxLength={300}
                value={form.meta_description}
                onChange={(e) => set('meta_description', e.target.value)}
              />
            </div>

            <div className="mb-3">
              <span className="form-label d-block">Brand colour</span>
              <ColorSwatches
                value={form.brand_color}
                onChange={(hex) => set('brand_color', hex)}
              />
              <input
                className="form-control mt-2"
                style={{ maxWidth: 160 }}
                value={form.brand_color}
                onChange={(e) => set('brand_color', e.target.value)}
                aria-label="Brand colour hex value"
              />
            </div>

            <div className="brand-preview">
              {form.logo_data_url || form.logo_preview_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.logo_data_url || form.logo_preview_url}
                  alt="Logo preview"
                  style={{ height: 34, borderRadius: 6 }}
                />
              ) : (
                <i
                  className="bi bi-grid-3x3-gap-fill"
                  style={{ fontSize: '1.6rem', color: 'var(--primary)' }}
                  aria-hidden="true"
                />
              )}
              <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                {form.site_title || 'Snapgrid'}
              </span>
            </div>

            <div className="mt-3">
              <label className="form-label" htmlFor="logo_file">
                Logo image
              </label>
              <input
                id="logo_file"
                type="file"
                accept="image/*"
                className="form-control"
                onChange={(e) => pickLogo(e.target.files?.[0])}
              />
              <small className="text-muted">PNG or JPEG, under 512KB.</small>
              {(form.logo_data_url || form.logo_preview_url) && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger mt-2"
                  onClick={() => setForm((f) => ({ ...f, logo_data_url: '', logo_remove: true }))}
                >
                  Remove logo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <i className="bi bi-shield-check me-2" aria-hidden="true" />
            Crossing Presets
          </div>
          <div className="card-body">
            <div className="preset-list">
              {presetLines.length === 0 ? (
                <span className="text-secondary" style={{ fontSize: '.8rem' }}>
                  No presets — visitors must type custom text.
                </span>
              ) : (
                presetLines.map((line) => (
                  <span className="preset-chip" key={line}>
                    {line}
                  </span>
                ))
              )}
            </div>

            <label className="form-label" htmlFor="crossing_presets">
              One preset per line
            </label>
            <textarea
              id="crossing_presets"
              className="form-control font-monospace"
              rows={8}
              style={{ fontSize: '.8rem' }}
              value={form.crossing_presets}
              onChange={(e) => set('crossing_presets', e.target.value)}
            />
            <small className="text-muted">
              A &ldquo;Custom text&hellip;&rdquo; option is always appended automatically.
            </small>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <i className="bi bi-gear me-2" aria-hidden="true" />
            Site Behaviour
          </div>
          <div className="card-body">
            <div className="mb-3">
              <label className="form-label" htmlFor="footer_text">
                Footer text
              </label>
              <input
                id="footer_text"
                className="form-control"
                maxLength={200}
                value={form.footer_text}
                onChange={(e) => set('footer_text', e.target.value)}
              />
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="login_path">
                Admin sign-in path
              </label>
              <input
                id="login_path"
                className="form-control"
                placeholder="/login"
                value={form.login_path}
                onChange={(e) => set('login_path', e.target.value)}
              />
              <small className="text-muted">
                Changing this only hides the link; it is not access control.
              </small>
            </div>

            <div className="form-check form-switch">
              <input
                className="form-check-input"
                type="checkbox"
                id="allow_public_uploads"
                checked={form.allow_public_uploads === '1'}
                onChange={(e) => set('allow_public_uploads', e.target.checked ? '1' : '0')}
              />
              <label className="form-check-label" htmlFor="allow_public_uploads">
                <strong>Allow anonymous uploads</strong>
                <small className="d-block text-muted">
                  When off, only signed-in staff can generate documents.
                </small>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 d-flex gap-2">
        <button type="submit" className="btn btn-primary">
          <i className="bi bi-check-lg me-1" aria-hidden="true" />
          Save settings
        </button>
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => setForm(initial)}
        >
          Reset
        </button>
      </div>
    </form>
  );
}
