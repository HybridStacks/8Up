'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Client-side filter box; the server still owns the query string. */
export function JobSearch({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);

  return (
    <form
      className="inline-form-row"
      onSubmit={(e) => {
        e.preventDefault();
        const sp = new URLSearchParams();
        if (value.trim()) sp.set('q', value.trim());
        router.push(`/jobs${sp.toString() ? `?${sp}` : ''}`);
      }}
    >
      <div style={{ position: 'relative', flex: '1 1 260px' }}>
        <input
          className="form-control"
          placeholder="Search by job title…"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Search jobs"
        />
      </div>
      <button type="submit" className="btn btn-primary">
        <i className="bi bi-search me-1" aria-hidden="true" />
        Search
      </button>
      {initialQuery && (
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={() => {
            setValue('');
            router.push('/jobs');
          }}
        >
          Clear
        </button>
      )}
    </form>
  );
}
