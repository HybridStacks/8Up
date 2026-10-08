// Compare job rows in SQLite against what /jobs renders.
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.argv[2] || './data/idmatrix.db';
const db = new DatabaseSync(dbPath);

const rows = db
  .prepare('SELECT public_id, job_title, created_at FROM jobs ORDER BY created_at DESC')
  .all();
console.log(`jobs in database: ${rows.length}`);
for (const r of rows) {
  console.log(`  ${r.public_id}  ${String(r.created_at).padEnd(26)}  ${r.job_title}`);
}

const users = db.prepare('SELECT id, username, role FROM users ORDER BY id').all();
console.log(`\nusers: ${users.length}`);
for (const u of users) console.log(`  ${u.id}  ${u.username} (${u.role})`);

const settings = db.prepare('SELECT key, value FROM settings').all();
console.log(`\nsettings: ${settings.length}`);
for (const s of settings) console.log(`  ${s.key} = ${String(s.value).slice(0, 60)}`);
db.close();
