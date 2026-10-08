import { redirect } from 'next/navigation';
import { PublicShell } from '@/components/admin/PublicShell';
import { LoginForm } from '@/components/admin/LoginForm';
import { currentUser } from '@/lib/auth';
import { getAllSettings } from '@/lib/db';

export const metadata = { title: 'Sign in — Snapgrid' };

export default async function LoginPage() {
  if (await currentUser()) redirect('/dashboard');

  const settings = getAllSettings();

  return (
    <PublicShell showAdminLink={false}>
      <div className="login-wrapper" style={{ minHeight: 'calc(100vh - 60px)' }}>
        <div className="login-card animate-in">
          <div className="text-center mb-3">
            <i
              className="bi bi-grid-3x3-gap-fill"
              style={{ fontSize: '2.5rem', color: 'var(--primary)' }}
              aria-hidden="true"
            />
          </div>
          <h2>{settings.site_title}</h2>
          <p className="subtitle">Sign in to your account</p>

          <LoginForm />
        </div>
      </div>
    </PublicShell>
  );
}
