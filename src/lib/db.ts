import { DatabaseSync } from 'node:sqlite';
import { DATABASE_PATH, ensureStorageDirs } from './config';

let instance: DatabaseSync | null = null;

/**
 * Single shared connection via Node's built-in SQLite.
 * Next.js dev hot-reload re-evaluates modules, so the handle is cached on
 * globalThis to avoid leaking file descriptors across recompiles.
 */
const globalRef = globalThis as typeof globalThis & { __8upDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (instance) return instance;
  if (globalRef.__8upDb) {
    instance = globalRef.__8upDb;
    return instance;
  }

  ensureStorageDirs();
  const conn = new DatabaseSync(DATABASE_PATH);

  conn.exec('PRAGMA journal_mode = WAL');
  conn.exec('PRAGMA foreign_keys = ON');
  conn.exec('PRAGMA busy_timeout = 5000');

  migrate(conn);
  seed(conn);

  instance = conn;
  globalRef.__8upDb = conn;
  return conn;
}

function migrate(conn: DatabaseSync): void {
  conn.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      role          TEXT    NOT NULL DEFAULT 'staff',
      theme_mode    TEXT    NOT NULL DEFAULT 'light',
      is_active     INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id         TEXT    PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT    NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT    NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id        TEXT    NOT NULL UNIQUE,
      user_id          INTEGER REFERENCES users(id) ON DELETE SET NULL,
      job_title        TEXT    NOT NULL,
      status           TEXT    NOT NULL DEFAULT 'complete',
      has_front        INTEGER NOT NULL DEFAULT 0,
      has_back         INTEGER NOT NULL DEFAULT 0,
      auto_crop        INTEGER NOT NULL DEFAULT 0,
      enhance          INTEGER NOT NULL DEFAULT 0,
      crossing_enabled INTEGER NOT NULL DEFAULT 0,
      crossing_text    TEXT    NOT NULL DEFAULT '',
      crossing_size    INTEGER NOT NULL DEFAULT 100,
      crossing_opacity INTEGER NOT NULL DEFAULT 50,
      crossing_bold    INTEGER NOT NULL DEFAULT 0,
      docx_path        TEXT,
      pdf_path         TEXT,
      created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created_at DESC);

    CREATE TABLE IF NOT EXISTS rate_limits (
      key        TEXT PRIMARY KEY,
      count      INTEGER NOT NULL,
      reset_at   INTEGER NOT NULL
    );
  `);
}

/** Every persisted setting, typed so callers never index blindly. */
export interface AppSettings {
  site_title: string;
  site_tagline: string;
  meta_description: string;
  brand_color: string;
  footer_text: string;
  logo_path: string;
  login_path: string;
  allow_public_uploads: string;
  crossing_presets: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  site_title: '8Up',
  site_tagline: 'ID Card Print',
  meta_description:
    '8Up — ID Card Print. Turn ID card photos into print-ready PDF and Word sheets with 8 cards in a 2x4 CR80 grid on A4, with selectable copies.',
  brand_color: '#059669',
  footer_text: '© 2026 8Up. All rights reserved.',
  logo_path: '',
  login_path: '/login',
  allow_public_uploads: '1',
  // One preset per line. "__custom__" is appended automatically.
  crossing_presets: [
    'FOR VERIFICATION ONLY',
    'FOR EDUCATIONAL RECORD ONLY',
    'FOR GOVERNMENT RECORD ONLY',
    'FOR SALE/PURCHASE OF ELECTRONICS ONLY',
    'FOR BANKING PURPOSE ONLY',
    'FOR SIM REGISTRATION ONLY',
    'FOR OFFICE RECORD ONLY',
  ].join('\n'),
};

function seed(conn: DatabaseSync): void {
  const insertSetting = conn.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING',
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, value);

  const count = conn.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number };
  if (count.n > 0) return;

  // Never seed a known default password: an unconfigured deployment must not
  // be reachable with guessable credentials. Seed only when explicitly set.
  const username = process.env.ADMIN_USERNAME?.trim() || '';
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username || !password) {
    console.warn(
      '[8up] no admin account seeded — set ADMIN_USERNAME and ADMIN_PASSWORD ' +
        'before first boot, then restart.',
    );
    return;
  }
  if (password.length < 8) {
    console.warn('[8up] ADMIN_PASSWORD is too short (< 8 chars); skipping admin seed.');
    return;
  }

  // Lazy import avoids a cycle at module-eval time.
  const { hashPassword } = require('./password') as typeof import('./password');
  conn
    .prepare(
      'INSERT INTO users (username, password_hash, role, theme_mode) VALUES (?, ?, ?, ?)',
    )
    .run(username, hashPassword(password), 'admin', 'dark');

  console.log(`[8up] seeded admin "${username}".`);
}

export function getSetting(key: string, fallback = ''): string {
  const row = db().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

export function getAllSettings(): AppSettings {
  const rows = db().prepare('SELECT key, value FROM settings').all() as {
    key: string;
    value: string;
  }[];
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    if (r.key in out) (out as Record<string, string>)[r.key] = r.value;
  }
  return out;
}

export function setSetting(key: string, value: string): void {
  db()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    )
    .run(key, value);
}
