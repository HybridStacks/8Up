import path from 'node:path';
import fs from 'node:fs';

export const ROOT = process.cwd();

export const STORAGE_DIR = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : path.join(ROOT, 'storage');

export const JOBS_DIR = path.join(STORAGE_DIR, 'jobs');
export const LOGOS_DIR = path.join(STORAGE_DIR, 'logos');
export const TMP_DIR = path.join(STORAGE_DIR, 'tmp');

export const DATABASE_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(ROOT, 'data', 'idmatrix.db');

/** Hard ceilings applied server-side. The client is never trusted. */
export const LIMITS = {
  /** Max bytes for a single decoded image. */
  maxImageBytes: 12 * 1024 * 1024,
  /** Max bytes for the whole request body. */
  maxBodyBytes: 30 * 1024 * 1024,
  /** Max chars of crossing text (matches the original maxlength). */
  maxCrossingChars: 150,
  /** Longest edge we keep after processing, matches the original cropper cap. */
  maxImageEdge: 3000,
  /** Jobs kept per session/user before the oldest are pruned. */
  maxJobsPerUser: 200,
} as const;

export function ensureStorageDirs(): void {
  for (const dir of [STORAGE_DIR, JOBS_DIR, LOGOS_DIR, TMP_DIR, path.dirname(DATABASE_PATH)]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export type GenerateKind = 'docx' | 'pdf' | 'both';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'admin' | 'staff';

export const CROSSING_PRESET_KEY = '__custom__';
export const CROSSING_PRESET_SENTINEL = CROSSING_PRESET_KEY;
