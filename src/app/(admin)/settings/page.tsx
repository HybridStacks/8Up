import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { SettingsFormPanel } from '@/components/admin/SettingsFormPanel';
import { requireAdminOrNull } from '@/lib/auth';
import { getAllSettings } from '@/lib/db';

export const metadata = { title: 'Settings \u2014 Snapgrid' };

export default async function SettingsPage() {
  const user = await requireAdminOrNull();
  if (!user) redirect('/forbidden');
  const s = getAllSettings();

  return (
    <AdminShell user={user} title="Settings" subtitle="Branding, presets and site behaviour">
      <SettingsFormPanel
        initial={{
          site_title: s.site_title,
          site_tagline: s.site_tagline,
          meta_description: s.meta_description,
          brand_color: s.brand_color,
          footer_text: s.footer_text,
          login_path: s.login_path,
          allow_public_uploads: s.allow_public_uploads,
          crossing_presets: s.crossing_presets,
          logo_preview_url: s.logo_path
            ? `/api/brand/logo?v=${encodeURIComponent(s.logo_path)}`
            : '',
          logo_data_url: '',
          logo_remove: false,
        }}
      />
    </AdminShell>
  );
}
