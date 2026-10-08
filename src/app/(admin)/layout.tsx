import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppProviders } from '@/components/providers/AppProviders';
import type { ThemeMode } from '@/lib/config';

export const dynamic = 'force-dynamic';

/**
 * Guard for every admin route. Authenticated users get server-side theme
 * persistence, mirroring the original's api/save_theme.php.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser().catch(() => null);
  if (!user) redirect('/login');

  return (
    <AppProviders initialTheme={user.themeMode as ThemeMode} canPersist>
      {children}
    </AppProviders>
  );
}
