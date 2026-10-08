import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from './db';
import { JOBS_DIR, LIMITS } from './config';
import { newPublicId } from './password';

export interface JobRow {
  id: number;
  public_id: string;
  user_id: number | null;
  job_title: string;
  status: string;
  has_front: number;
  has_back: number;
  auto_crop: number;
  enhance: number;
  crossing_enabled: number;
  crossing_text: string;
  crossing_size: number;
  crossing_opacity: number;
  crossing_bold: number;
  docx_path: string | null;
  pdf_path: string | null;
  created_at: string;
}

export type NewJobInput = Omit<
  JobRow,
  'id' | 'public_id' | 'status' | 'docx_path' | 'pdf_path' | 'created_at'
>;

export function jobDir(publicId: string): string {
  return path.join(JOBS_DIR, publicId);
}

/** Guards against traversal via a crafted public_id. */
export function isSafePublicId(id: string): boolean {
  return /^[A-Za-z0-9_-]{16,64}$/.test(id);
}

export function createJob(input: NewJobInput): { id: number; publicId: string } {
  const publicId = newPublicId();
  const result = db()
    .prepare(
      `INSERT INTO jobs
        (public_id, user_id, job_title, has_front, has_back, auto_crop, enhance,
         crossing_enabled, crossing_text, crossing_size, crossing_opacity, crossing_bold)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      publicId,
      input.user_id,
      input.job_title,
      input.has_front,
      input.has_back,
      input.auto_crop,
      input.enhance,
      input.crossing_enabled,
      input.crossing_text,
      input.crossing_size,
      input.crossing_opacity,
      input.crossing_bold,
    );

  return { id: Number(result.lastInsertRowid), publicId };
}

export function findJob(publicId: string): JobRow | null {
  if (!isSafePublicId(publicId)) return null;
  const row = db().prepare('SELECT * FROM jobs WHERE public_id = ?').get(publicId) as
    | JobRow
    | undefined;
  return row ?? null;
}

export function attachArtifacts(
  publicId: string,
  artifacts: { docx?: string; pdf?: string },
): void {
  db()
    .prepare(
      `UPDATE jobs SET docx_path = ?, pdf_path = ?, status = 'complete' WHERE public_id = ?`,
    )
    .run(artifacts.docx ?? null, artifacts.pdf ?? null, publicId);
}

export function markJobFailed(publicId: string): void {
  db().prepare("UPDATE jobs SET status = 'failed' WHERE public_id = ?").run(publicId);
}

export function listJobs(opts: { userId?: number | null; limit?: number; offset?: number } = {}): {
  rows: JobRow[];
  total: number;
} {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);

  const where: string[] = [];
  const params: (number | string)[] = [];
  if (opts.userId !== undefined) {
    if (opts.userId === null) where.push('user_id IS NULL');
    else {
      where.push('user_id = ?');
      params.push(opts.userId);
    }
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = (
    db().prepare(`SELECT COUNT(*) AS n FROM jobs ${clause}`).get(...params) as { n: number }
  ).n;
  const rows = db()
    .prepare(`SELECT * FROM jobs ${clause} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as JobRow[];

  return { rows, total };
}

export function deleteJob(publicId: string): boolean {
  const job = findJob(publicId);
  if (!job) return false;
  db().prepare('DELETE FROM jobs WHERE public_id = ?').run(publicId);
  void fs.rm(jobDir(publicId), { recursive: true, force: true }).catch(() => {
    /* artifact cleanup is best-effort */
  });
  return true;
}

/** Trims each user back to LIMITS.maxJobsPerUser jobs, deleting files too. */
export async function pruneUserJobs(userId: number | null): Promise<void> {
  const ownerClause = userId === null ? 'user_id IS NULL' : 'user_id = ?';
  const params = userId === null ? [] : [userId];

  const stale = db()
    .prepare(
      `SELECT public_id FROM jobs WHERE ${ownerClause}
        ORDER BY id DESC LIMIT -1 OFFSET ${LIMITS.maxJobsPerUser}`,
    )
    .all(...params) as { public_id: string }[];

  for (const { public_id } of stale) deleteJob(public_id);
}

export async function writeArtifact(
  publicId: string,
  name: string,
  data: Buffer,
): Promise<string> {
  const dir = jobDir(publicId);
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, name);
  await fs.writeFile(target, data);
  return target;
}

/** Absolute path inside the job dir, or null if it would escape. */
export async function readArtifact(publicId: string, name: string): Promise<Buffer | null> {
  if (!isSafePublicId(publicId)) return null;
  const target = path.resolve(jobDir(publicId), name);
  const root = path.resolve(jobDir(publicId));
  if (!target.startsWith(root + path.sep)) return null;
  try {
    return await fs.readFile(target);
  } catch {
    return null;
  }
}

export function jobStats(): { total: number; today: number; withPdf: number; withDocx: number } {
  const row = db()
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN date(created_at) = date('now') THEN 1 ELSE 0 END) AS today,
         SUM(CASE WHEN pdf_path IS NOT NULL THEN 1 ELSE 0 END) AS withPdf,
         SUM(CASE WHEN docx_path IS NOT NULL THEN 1 ELSE 0 END) AS withDocx
       FROM jobs`,
    )
    .get() as { total: number; today: number; withPdf: number; withDocx: number };

  return {
    total: row.total ?? 0,
    today: row.today ?? 0,
    withPdf: row.withPdf ?? 0,
    withDocx: row.withDocx ?? 0,
  };
}
