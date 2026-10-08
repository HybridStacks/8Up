import path from 'node:path';
import fs from 'node:fs';
import { AdminChrome, SidebarNav, NAV } from './AdminChrome';
import { getAllSettings } from '@/lib/db';
import { LOGOS_DIR } from '@/lib/config';

function resolveLogo(logoPath: string): string {
  if (!logoPath) return '';
  const candidate = path.join(LOGOS_DIR, path.basename(logoPath));
  if (!fs.existsSync(candidate)) return '';
  return `/api/brand/logo?v=${encodeURIComponent(logoPath)}`;
}

/**
 * The admin chrome: fixed topbar + fixed sidebar + offset content region, all
 * implemented purely through app.css. This component only supplies the markup
 * those rules expect — `.sidebar-overlay` must stay a sibling *after*
 * `.sidebar` for the CSS `~` selector to show the mobile dimmer.
 */
export function AdminShell({
  user,
  children,
  title,
  subtitle,
  actions,
}: {
  user: { username: string; role: 'admin' | 'staff' };
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const settings = getAllSettings();
  const logoSrc = resolveLogo(settings.logo_path);

  return (
    <>
      <AdminChrome user={user} siteTitle={settings.site_title} logoSrc={logoSrc}>
        <SidebarNav sections={NAV} role={user.role} />
      </AdminChrome>

      <main className="main-content">
        <div className="content-wrapper">
          <div className="page-header">
            <div>
              <h1>{title}</h1>
              {subtitle && <div className="page-subtitle">{subtitle}</div>}
            </div>
            {actions && <div className="d-flex gap-2 flex-wrap">{actions}</div>}
          </div>
          {children}
        </div>
      </main>

      <footer className="app-footer">{settings.footer_text}</footer>
    </>
  );
}
