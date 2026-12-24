import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import '@/styles/app.css';
import '@/styles/port.css';

import { getAllSettings, db } from '@/lib/db';
import { hexToRgbTriplet, safeBrandColor, shade } from '@/lib/color';
import { ServiceWorkerRegister } from '@/components/providers/ServiceWorkerRegister';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export function generateMetadata(): Metadata {
  const s = getAllSettings();
  return {
    title: `${s.site_title} — ${s.site_tagline}`,
    description: s.meta_description,
    applicationName: s.site_title,
    manifest: '/manifest.webmanifest',
    appleWebApp: { capable: true, title: s.site_title, statusBarStyle: 'default' },
    icons: {
      icon: '/favicon.svg',
      apple: '/apple-touch-icon.png',
    },
    other: { 'theme-color': '#059669' },
  };
}

export const dynamic = 'force-dynamic';

/**
 * Deliberately provider-free: the public and admin shells each mount their own
 * AppProviders so the two themes can never race over <html data-bs-theme>.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = getAllSettings();

  const brand = safeBrandColor(settings.brand_color);
  const triplet = hexToRgbTriplet(brand) ?? '37, 99, 235';
  const primaryHover = shade(brand, -0.12);

  // The original injected --primary per page; it is now sourced from settings,
  // which is what made the admin theming work in the first place.
  const brandCss = `
    :root, [data-bs-theme="dark"] {
      --primary: ${brand};
      --primary-rgb: ${triplet};
      --primary-hover: ${primaryHover}dd;
      --font-family: var(--font-inter), system-ui, -apple-system, sans-serif;
    }
    .btn-primary { background: var(--primary) !important; border-color: var(--primary) !important; }
    .btn-primary:hover { background: var(--primary-hover) !important; border-color: var(--primary-hover) !important; }
  `;

  // Touch the DB at boot so schema creation + admin seeding happen before the
  // first request rather than lazily mid-render.
  db();

  return (
    <html lang="en" data-bs-theme="light" className={inter.variable}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: brandCss }} />
      </head>
      <body className="theme-light">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
