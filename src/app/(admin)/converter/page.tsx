import { AdminShell } from '@/components/admin/AdminShell';
import { ConverterForm } from '@/components/converter/ConverterForm';
import { requireUser } from '@/lib/auth';
import { getSetting } from '@/lib/db';

export const metadata = { title: 'Converter — Snapgrid' };

export default async function AdminConverterPage() {
  const user = await requireUser();

  const presets = getSetting('crossing_presets')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <AdminShell
      user={user}
      title="Converter"
      subtitle="Create a new print job from ID card images"
    >
      <div className="row">
        <div className="col-lg-9">
          <ConverterForm
            presets={presets}
            isAuthenticated
            showTitleField
            initialTitle={`Job — ${new Date().toLocaleString()}`}
          />
        </div>
      </div>
    </AdminShell>
  );
}
