'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/providers/ToastProvider';
import { useLoading } from '@/components/providers/LoadingProvider';

export function DeleteJobButton({
  jobId,
  title,
}: {
  jobId: string;
  title: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const { showLoading, hideLoading } = useLoading();
  const [confirming, setConfirming] = useState(false);

  const remove = async () => {
    showLoading('Deleting job…');
    try {
      const res = await fetch(`/api/jobs/${jobId}`, { method: 'DELETE' });
      hideLoading();

      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { message?: string };
        showToast(payload.message ?? 'Could not delete that job.', 'danger');
        return;
      }

      showToast('Job deleted.', 'success');
      router.push('/jobs');
      router.refresh();
    } catch {
      hideLoading();
      showToast('Could not reach the server.', 'danger');
    }
  };

  if (!confirming) {
    return (
      <button
        type="button"
        className="btn btn-outline-danger"
        onClick={() => setConfirming(true)}
      >
        <i className="bi bi-trash me-1" aria-hidden="true" />
        Delete
      </button>
    );
  }

  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => void remove()}>
        <i className="bi bi-trash me-1" aria-hidden="true" />
        Confirm delete
      </button>
      <button
        type="button"
        className="btn btn-outline-secondary"
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </>
  );
}
