import Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function openDatabase(filename: string) {
  const db = new Database(filename, { timeout: 1000 });
  const version = db.prepare('select sqlite_version() as v').get() as { v: string };
  if (version.v.localeCompare('3.51.3', undefined, { numeric: true }) < 0) {
    db.close();
    throw new Error('SQLite 3.51.3 or newer is required (WAL reset fix)');
  }
  db.pragma('journal_mode = WAL'); db.pragma('synchronous = FULL');
  db.pragma('foreign_keys = ON'); db.pragma('cache_size = -16384');
  return db;
}
export function migrate(db: Database.Database) {
  db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, hash TEXT NOT NULL)');
  const dir = fileURLToPath(new URL('./migrations/', import.meta.url));
  for (const name of readdirSync(dir).filter(x => x.endsWith('.sql')).sort()) {
    const sql = readFileSync(`${dir}/${name}`, 'utf8');
    const hash = createHash('sha256').update(sql).digest('hex');
    const old = db.prepare('SELECT hash FROM migrations WHERE name=?').get(name) as any;
    if (old && old.hash !== hash) throw new Error(`Migration checksum changed: ${name}`);
    if (!old) db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO migrations VALUES (?,?)').run(name, hash);
    }).immediate();
  }
  db.prepare("INSERT OR IGNORE INTO server_state VALUES (1, ?, 0)").run(randomUUID());
}
export class DomainError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const conflict = () => { throw new DomainError(409, '云端版本已更新，修改已保留，请重新载入后对比'); };
