'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/QuickActionCard';
import { useToast } from '@/components/providers/ToastProvider';
import { useLoading } from '@/components/providers/LoadingProvider';
import type { UserRow } from '@/app/api/users/route';

export function UsersPanel({
  users: initial,
  currentUserId,
}: {
  users: UserRow[];
  currentUserId: number;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { showLoading, hideLoading } = useLoading();

  const [users, setUsers] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'staff'>('staff');
  const [resetFor, setResetFor] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const refresh = async () => {
    const res = await fetch('/api/users');
    const payload = (await res.json()) as { users?: UserRow[] };
    if (payload.users) setUsers(payload.users);
  };

  const call = async (method: string, body: Record<string, unknown>) => {
    showLoading(method === 'POST' ? 'Creating user…' : 'Updating user…');
    try {
      const res = await fetch('/api/users', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as { success: boolean; message: string };
      hideLoading();
      showToast(payload.message, payload.success ? 'success' : 'danger');
      return payload.success;
    } catch {
      hideLoading();
      showToast('Could not reach the server.', 'danger');
      return false;
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call('POST', { username, password, role })) {
      setUsername('');
      setPassword('');
      setCreating(false);
      await refresh();
      router.refresh();
    }
  };

  const saveReset = async (id: number) => {
    if (!resetPassword) return;
    if (await call('PATCH', { id, password: resetPassword })) {
      setResetFor(null);
      setResetPassword('');
    }
  };

  const toggleActive = async (u: UserRow) => {
    if (await call('PATCH', { id: u.id, is_active: !u.is_active })) {
      await refresh();
      router.refresh();
    }
  };

  const changeRole = async (u: UserRow, next: 'admin' | 'staff') => {
    if (await call('PATCH', { id: u.id, role: next })) {
      await refresh();
      router.refresh();
    }
  };

  const remove = async (u: UserRow) => {
    if (!window.confirm(`Delete ${u.username}? Their jobs are kept but unlinked.`)) return;
    showLoading('Deleting user…');
    try {
      const res = await fetch(`/api/users?id=${u.id}`, { method: 'DELETE' });
      const payload = (await res.json()) as { success: boolean; message: string };
      hideLoading();
      showToast(payload.message, payload.success ? 'success' : 'danger');
      if (payload.success) {
        await refresh();
        router.refresh();
      }
    } catch {
      hideLoading();
      showToast('Could not reach the server.', 'danger');
    }
  };

  return (
    <>
      <div className="card mb-4">
        <div className="card-header d-flex justify-content-between align-items-center">
          <span>
            <i className="bi bi-person-plus me-2" aria-hidden="true" />
            Add User
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={() => setCreating((v) => !v)}
          >
            {creating ? 'Close' : 'New user'}
          </button>
        </div>
        {creating && (
          <div className="card-body">
            <form onSubmit={create}>
              <div className="row g-3">
                <div className="col-md-4">
                  <label className="form-label" htmlFor="new_username">
                    Username
                  </label>
                  <input
                    id="new_username"
                    className="form-control"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="j.doe"
                    required
                    minLength={3}
                    maxLength={32}
                  />
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="new_password">
                    Password
                  </label>
                  <input
                    id="new_password"
                    type="password"
                    className="form-control"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </div>
                <div className="col-md-2">
                  <label className="form-label" htmlFor="new_role">
                    Role
                  </label>
                  <select
                    id="new_role"
                    className="form-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'admin' | 'staff')}
                  >
                    <option value="staff">Staff</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="col-md-2 d-flex align-items-end">
                  <button type="submit" className="btn btn-primary w-100">
                    Create
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <i className="bi bi-people me-2" aria-hidden="true" />
          Users
        </div>
        <div className="card-body p-0">
          <div className="table-responsive">
            <table className="table mb-0">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Jobs</th>
                  <th>Last login</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.username}</strong>
                      {u.id === currentUserId && (
                        <small className="text-secondary"> (you)</small>
                      )}
                    </td>
                    <td>
                      <select
                        className="form-select form-select-sm"
                        style={{ width: 120 }}
                        value={u.role}
                        onChange={(e) => void changeRole(u, e.target.value as 'admin' | 'staff')}
                        disabled={u.id === currentUserId}
                        aria-label={`Role for ${u.username}`}
                      >
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td>
                      {u.is_active ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Disabled</Badge>}
                    </td>
                    <td>{u.job_count ?? 0}</td>
                    <td style={{ fontSize: '.8rem' }}>
                      {u.last_login_at ?? 'Never'}
                    </td>
                    <td className="text-end">
                      {resetFor === u.id ? (
                        <div className="d-inline-flex gap-1">
                          <input
                            type="password"
                            className="form-control form-control-sm"
                            style={{ width: 150 }}
                            placeholder="New password"
                            value={resetPassword}
                            onChange={(e) => setResetPassword(e.target.value)}
                            aria-label={`New password for ${u.username}`}
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => void saveReset(u.id)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => {
                              setResetFor(null);
                              setResetPassword('');
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() => setResetFor(u.id)}
                          >
                            <i className="bi bi-key" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => void toggleActive(u)}
                            disabled={u.id === currentUserId}
                            title={u.is_active ? 'Disable' : 'Enable'}
                          >
                            <i className={`bi ${u.is_active ? 'bi-toggle-on' : 'bi-toggle-off'}`} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => void remove(u)}
                            disabled={u.id === currentUserId}
                            title="Delete"
                          >
                            <i className="bi bi-trash" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
