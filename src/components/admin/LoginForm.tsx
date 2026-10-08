'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/providers/ToastProvider';

/** Port of login.php's form, including the inline button spinner. */
export function LoginForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const router = useRouter();
  const { showToast } = useToast();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    setBusy(true);
    setError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const payload = (await res.json()) as { success: boolean; message: string };

      if (payload.success) {
        showToast('Signed in.', 'success');
        router.replace(redirectTo);
        router.refresh();
        return;
      }
      setError(payload.message);
    } catch {
      setError('Connection error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="loginForm" onSubmit={submit} autoComplete="off">
      <div className="mb-3">
        <label className="form-label" htmlFor="username">
          Username
        </label>
        <div className="input-group">
          <span className="input-group-text">
            <i className="bi bi-person" aria-hidden="true" />
          </span>
          <input
            type="text"
            className="form-control"
            id="username"
            name="username"
            placeholder="Enter username"
            required
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
      </div>

      <div className="mb-4">
        <label className="form-label" htmlFor="password">
          Password
        </label>
        <div className="input-group">
          <span className="input-group-text">
            <i className="bi bi-lock" aria-hidden="true" />
          </span>
          <input
            type="password"
            className="form-control"
            id="password"
            name="password"
            placeholder="Enter password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="alert alert-danger py-2" style={{ fontSize: '.85rem' }} role="alert">
          {error}
        </div>
      )}

      <button type="submit" className="btn btn-primary" id="loginBtn" disabled={busy}>
        <span className="btn-text">Sign In</span>
        {busy && <span className="spinner-border spinner-border-sm ms-2" aria-hidden="true" />}
      </button>
    </form>
  );
}
