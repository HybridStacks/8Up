import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { Badge } from '@/components/ui/QuickActionCard';
import { requireUser } from '@/lib/auth';
import { findJob } from '@/lib/jobs';
import { DeleteJobButton } from '@/components/admin/DeleteJobButton';
import { JobImage } from '@/components/admin/JobThumb';

export const metadata = { title: 'Job — Snapgrid' };

function formatDate(value: string): string {
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'medium' });
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  const job = findJob(id);
  if (!job) notFound();

  return (
    <AdminShell
      user={user}
      title={job.job_title}
      subtitle={`Created ${formatDate(job.created_at)}`}
      actions={
        <>
          <Link href="/jobs" className="btn btn-outline-secondary">
            <i className="bi bi-arrow-left me-1" aria-hidden="true" />
            Back
          </Link>
          <DeleteJobButton jobId={job.public_id} title={job.job_title} />
        </>
      }
    >
      <div className="settings-grid">
        <div className="card">
          <div className="card-header">
            <i className="bi bi-images me-2" aria-hidden="true" />
            Source Images
          </div>
          <div className="card-body">
            <div className="row g-3">
              {job.has_front ? (
                <div className="col-6">
                  <JobImage
                    publicId={job.public_id}
                    side="front"
                    size="image"
                    ready={job.status === 'complete'}
                    alt="Front side"
                    style={{ width: '100%', borderRadius: 'var(--radius-sm)' }}
                  />
                  <div className="text-center mt-1">
                    <small className="text-secondary">Front</small>
                  </div>
                </div>
              ) : null}
              {job.has_back ? (
                <div className="col-6">
                  <JobImage
                    publicId={job.public_id}
                    side="back"
                    size="image"
                    ready={job.status === 'complete'}
                    alt="Back side"
                    style={{ width: '100%', borderRadius: 'var(--radius-sm)' }}
                  />
                  <div className="text-center mt-1">
                    <small className="text-secondary">Back</small>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div>
          <div className="card mb-3">
            <div className="card-header">
              <i className="bi bi-download me-2" aria-hidden="true" />
              Downloads
            </div>
            <div className="card-body d-flex flex-wrap gap-2 result-links">
              {job.docx_path ? (
                <a href={`/api/download/${job.public_id}/docx`} className="btn btn-primary" download>
                  <i className="bi bi-file-earmark-word me-1" aria-hidden="true" />
                  Download Word
                </a>
              ) : null}
              {job.pdf_path ? (
                <>
                  <a href={`/api/download/${job.public_id}/pdf`} className="btn btn-outline-primary">
                    <i className="bi bi-download me-1" aria-hidden="true" />
                    Download PDF
                  </a>
                  <a
                    href={`/api/preview/${job.public_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline-primary"
                  >
                    <i className="bi bi-eye me-1" aria-hidden="true" />
                    PDF Preview
                  </a>
                </>
              ) : null}
              {!job.docx_path && !job.pdf_path ? (
                <span className="text-secondary">
                  <i className="bi bi-exclamation-circle me-1" aria-hidden="true" />
                  This job did not complete successfully.
                </span>
              ) : null}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <i className="bi bi-info-circle me-2" aria-hidden="true" />
              Job Details
            </div>
            <div className="card-body">
              <table className="table mb-0">
                <tbody>
                  <tr>
                    <td className="text-secondary">Status</td>
                    <td className="text-end">
                      <Badge tone={job.status === 'complete' ? 'success' : 'danger'}>
                        {job.status}
                      </Badge>
                    </td>
                  </tr>
                  <tr>
                    <td className="text-secondary">Owner</td>
                    <td className="text-end">
                      {job.user_id === null ? 'Public (anonymous)' : `User #${job.user_id}`}
                    </td>
                  </tr>
                  <tr>
                    <td className="text-secondary">Auto edge crop</td>
                    <td className="text-end">{job.auto_crop ? 'On' : 'Off'}</td>
                  </tr>
                  <tr>
                    <td className="text-secondary">Magic enhance</td>
                    <td className="text-end">{job.enhance ? 'On' : 'Off'}</td>
                  </tr>
                  <tr>
                    <td className="text-secondary">Crossing</td>
                    <td className="text-end">
                      {job.crossing_enabled ? (
                        <>
                          <div>{job.crossing_text}</div>
                          <small className="text-secondary">
                            {job.crossing_size}% size · {job.crossing_opacity}% visible
                            {job.crossing_bold ? ' · bold' : ''}
                          </small>
                        </>
                      ) : (
                        'Off'
                      )}
                    </td>
                  </tr>
                  <tr>
                    <td className="text-secondary">Job ID</td>
                    <td className="text-end">
                      <code style={{ fontSize: '.75rem' }}>{job.public_id}</code>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
