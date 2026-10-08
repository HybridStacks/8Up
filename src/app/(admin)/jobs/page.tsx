import Link from 'next/link';
import { AdminShell } from '@/components/admin/AdminShell';
import { Badge, EmptyState } from '@/components/ui/QuickActionCard';
import { requireUser } from '@/lib/auth';
import { listJobs } from '@/lib/jobs';
import { JobSearch } from '@/components/admin/JobSearch';
import { JobImage } from '@/components/admin/JobThumb';

export const metadata = { title: 'Jobs — Snapgrid' };

const PAGE_SIZE = 25;

function formatDate(value: string): string {
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;

  const q = (params.q ?? '').trim().slice(0, 120);
  const page = Math.max(1, Number(params.page ?? 1) || 1);

  const { rows, total } = listJobs({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const filtered = q
    ? rows.filter((r) => r.job_title.toLowerCase().includes(q.toLowerCase()))
    : rows;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const buildHref = (target: number): string => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    sp.set('page', String(target));
    return `/jobs?${sp.toString()}`;
  };

  return (
    <AdminShell
      user={user}
      title="Jobs"
      subtitle={`${total} job${total === 1 ? '' : 's'} recorded`}
      actions={
        <Link href="/converter" className="btn btn-primary">
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />
          New Job
        </Link>
      }
    >
      <div className="card mb-4">
        <div className="card-body">
          <JobSearch initialQuery={q} />
        </div>
      </div>

      <div className="card">
        <div className="card-body p-0">
          {filtered.length === 0 ? (
            <EmptyState
              icon="bi-folder2-open"
              title={q ? 'No jobs match that search' : 'No jobs yet'}
              detail={q ? 'Try a different search term.' : 'Create your first job from the converter.'}
              action={
                <Link href="/converter" className="btn btn-primary btn-sm">
                  Open converter
                </Link>
              }
            />
          ) : (
            <div className="table-responsive">
              <table className="table mb-0">
                <thead>
                  <tr>
                    <th>Preview</th>
                    <th>Title</th>
                    <th>Sides</th>
                    <th>Options</th>
                    <th>Files</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((job) => (
                    <tr key={job.public_id}>
                      <td>
                        <JobImage publicId={job.public_id} ready={job.status === 'complete'} />
                      </td>
                      <td>
                        <div className="job-title-cell">{job.job_title}</div>
                        {job.user_id === null && (
                          <small className="text-secondary">Public job</small>
                        )}
                      </td>
                      <td>
                        {job.has_front && job.has_back
                          ? 'Front + Back'
                          : job.has_front
                            ? 'Front'
                            : 'Back'}
                      </td>
                      <td>
                        <div className="d-flex gap-1 flex-wrap">
                          {job.auto_crop ? <Badge tone="primary">crop</Badge> : null}
                          {job.enhance ? <Badge tone="primary">enhance</Badge> : null}
                          {job.crossing_enabled ? (
                            <Badge tone="primary">crossed</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        {job.docx_path ? (
                          <i className="bi bi-file-earmark-word text-success me-1" aria-label="Word" />
                        ) : null}
                        {job.pdf_path ? (
                          <i className="bi bi-file-earmark-pdf text-danger me-1" aria-label="PDF" />
                        ) : null}
                        {!job.docx_path && !job.pdf_path ? (
                          <span className="text-secondary">—</span>
                        ) : null}
                      </td>
                      <td style={{ fontSize: '.82rem' }}>{formatDate(job.created_at)}</td>
                      <td className="text-end">
                        <Link
                          href={`/jobs/${job.public_id}`}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <nav className="mt-3 d-flex justify-content-center" aria-label="Job pages">
          <ul className="pagination mb-0">
            <li className={`page-item${page <= 1 ? ' disabled' : ''}`}>
              <Link className="page-link" href={buildHref(page - 1)}>
                Previous
              </Link>
            </li>
            <li className="page-item disabled">
              <span className="page-link">
                Page {page} of {totalPages}
              </span>
            </li>
            <li className={`page-item${page >= totalPages ? ' disabled' : ''}`}>
              <Link className="page-link" href={buildHref(page + 1)}>
                Next
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </AdminShell>
  );
}
