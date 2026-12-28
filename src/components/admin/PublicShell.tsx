import Link from 'next/link';
import path from 'node:path';
import fs from 'node:fs';
import { getAllSettings } from '@/lib/db';
import { LOGOS_DIR } from '@/lib/config';
import { ThemeIcon } from '@/components/providers/AppProviders';
import { ThemeToggleButton } from '@/components/providers/ThemeToggleButton';

/**
 * The public shell, lifted from index.php's markup: a sticky topbar, a
 * centred 960px column, and a hairline footer. No sidebar here.
 */
export function PublicShell({
  children,
  showAdminLink = true,
}: {
  children: React.ReactNode;
  showAdminLink?: boolean;
}) {
  const settings = getAllSettings();

  let logoSrc = '';
  if (settings.logo_path) {
    const candidate = path.join(LOGOS_DIR, path.basename(settings.logo_path));
    if (fs.existsSync(candidate)) logoSrc = `/api/brand/logo?v=${encodeURIComponent(settings.logo_path)}`;
  }

  return (
    <>
      <header className="public-topbar">
        <Link href="/" className="brand-logo-slot" aria-label="8Up home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc || '/logo.svg'} alt="8Up logo" className="brand-logo" />
        </Link>
        <Link href="/" className="brand">
          <span className="brand-lockup">
            <span className="brand-line">
              <span className="brand-name">{settings.site_title}</span>
              <span className="brand-tagline">ID Card Print</span>
            </span>
            <span className="brand-subtitle">Print-ready PDF &amp; Word sheets · 2&times;4 CR80 on A4</span>
          </span>
        </Link>

        <div className="nav-actions">
          <ThemeToggleButton id="publicThemeToggle" icon={<ThemeIcon which="public" />} />
          {showAdminLink && (
            <Link href={settings.login_path || '/login'} className="btn btn-sm btn-outline-primary admin-link" aria-label="Admin login" title="Admin login">
              <i className="bi bi-box-arrow-in-right" aria-hidden="true" />
              <span className="admin-label">Admin</span>
            </Link>
          )}
        </div>
      </header>

      <div className="public-main">{children}</div>

      <footer className="public-footer">{settings.footer_text}</footer>
    </>
  );
}
