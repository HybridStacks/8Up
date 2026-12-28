import { PublicShell } from '@/components/admin/PublicShell';
import { ConverterForm } from '@/components/converter/ConverterForm';
import { getSetting } from '@/lib/db';
import { currentUser } from '@/lib/auth';

function parsePresets(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export default async function PublicConverterPage() {
  const user = await currentUser();
  const presets = parsePresets(getSetting('crossing_presets'));
  const uploadsOpen = getSetting('allow_public_uploads', '1') === '1';

  // Staff get the same tool, plus job naming — signed-in users can also reach
  // the full admin workspace from the topbar instead.
  const disabled = !uploadsOpen && !user;

  return (
    <PublicShell showAdminLink={!user}>
      <ConverterForm
        presets={presets}
        disabled={disabled}
        isAuthenticated={Boolean(user)}
        showTitleField={Boolean(user)}
        initialTitle={user ? `Job — ${new Date().toLocaleString()}` : undefined}
      />
    </PublicShell>
  );
}
