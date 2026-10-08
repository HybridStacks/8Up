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
        <Link href="/" className="brand">
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="" className="brand-logo" />
          ) : (
            <i className="bi bi-grid-3x3-gap-fill brand-icon" aria-hidden="true" />
          )}
          <span className="brand-name">{settings.site_title}</span>
        </Link>

        <div className="nav-actions">
          <ThemeToggleButton id="publicThemeToggle" icon={<ThemeIcon which="public" />} />
          {showAdminLink && (
            <Link href={settings.login_path || '/login'} className="btn btn-sm btn-outline-primary">
              <i className="bi bi-box-arrow-in-right me-1" aria-hidden="true" />
              Admin
            </Link>
          )}
        </div>
      </header>

      <div className="public-main">{children}</div>

      <footer className="public-footer">{settings.footer_text}</footer>
    </>
  );
}
