import Link from 'next/link';
import { AdminShell } from '@/components/admin/AdminShell';
import { StatCard } from '@/components/ui/StatCard';
import { QuickActionCard } from '@/components/ui/QuickActionCard';
import { requireUser } from '@/lib/auth';
import { jobStats, listJobs } from '@/lib/jobs';
import { db } from '@/lib/db';

export const metadata = { title: 'Dashboard — Snapgrid' };

function formatDate(value: string): string {
  const d = new Date(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default async function DashboardPage() {
  const user = await requireUser();

  const stats = jobStats();
  const { rows: recent } = listJobs({ limit: 8 });
  const userCount = (db().prepare('SELECT COUNT(*) AS n FROM users WHERE is_active = 1').get() as {
    n: number;
  }).n;

  return (
    <AdminShell
      user={user}
      title="Dashboard"
      subtitle="System overview and recent activity"
    >
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3">
          <StatCard icon="bi-folder2-open" tone="purple" value={stats.total} label="Total Jobs" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <StatCard icon="bi-lightning-charge" tone="green" value={stats.today} label="Jobs Today" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <StatCard icon="bi-file-earmark-pdf" tone="orange" value={stats.withPdf} label="PDFs Generated" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <StatCard icon="bi-people" tone="blue" value={userCount} label="Active Users" />
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header">
          <i className="bi bi-lightning-charge me-2" aria-hidden="true" />
          Quick Actions
        </div>
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-6">
              <QuickActionCard
                href="/converter"
                icon="bi-printer"
                title="Open Converter"
                detail="Create a new print job"
              />
            </div>
            <div className="col-md-6">
              <QuickActionCard
                href="/jobs"
                icon="bi-folder2-open"
                title="Browse Jobs"
                detail="Review and download past jobs"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center">
          <span>
            <i className="bi bi-clock-history me-2" aria-hidden="true" />
            Recent Jobs
          </span>
          <Link href="/jobs" className="btn btn-sm btn-outline-primary">
            View all
          </Link>
        </div>
        <div className="card-body p-0">
          {recent.length === 0 ? (
            <div className="empty-state">
              <i className="bi bi-inbox" aria-hidden="true" />
              <h3>No jobs yet</h3>
              <p>Generated jobs will appear here.</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table mb-0">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Sides</th>
                    <th>Crossing</th>
                    <th>Files</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {recent.map((job) => (
                    <tr key={job.public_id}>
                      <td>
                        <div className="job-title-cell">{job.job_title}</div>
                      </td>
                      <td>
                        {job.has_front && job.has_back
                          ? 'Front + Back'
                          : job.has_front
                            ? 'Front'
                            : 'Back'}
                      </td>
                      <td>
                        {job.crossing_enabled ? (
                          <span className="badge" style={{ background: 'rgba(37,99,235,.12)', color: 'var(--primary)' }}>
                            {job.crossing_text}
                          </span>
                        ) : (
                          <span className="text-secondary">—</span>
                        )}
                      </td>
                      <td>
                        <i className="bi bi-file-earmark-word me-1" aria-hidden="true" />
                        {job.docx_path ? 'W' : '–'}
                        <span className="mx-2">·</span>
                        <i className="bi bi-file-earmark-pdf me-1" aria-hidden="true" />
                        {job.pdf_path ? 'PDF' : '–'}
                      </td>
                      <td style={{ fontSize: '.82rem' }}>{formatDate(job.created_at)}</td>
                      <td className="text-end">
                        <Link
                          href={`/jobs/${job.public_id}`}
                          className="btn btn-sm btn-outline-primary"
                          aria-label={`Open ${job.job_title}`}
                        >
                          <i className="bi bi-arrow-right" aria-hidden="true" />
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
    </AdminShell>
  );
}
