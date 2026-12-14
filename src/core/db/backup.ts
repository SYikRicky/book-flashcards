import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";

const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}\.sqlite$/;

/** Copies the live database with SQLite's online backup API to `<dir>/YYYY-MM-DD.sqlite` (UTC date). */
export async function backupDb(db: Database.Database, dir: string, now: Date): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const target = join(dir, `${now.toISOString().slice(0, 10)}.sqlite`);
  const partial = `${target}.partial`;
  if (existsSync(partial)) rmSync(partial);
  await db.backup(partial);
  renameSync(partial, target);
  return target;
}

/** Deletes all but the newest `keep` dated backups in `dir`; other files are left alone. */
export function pruneBackups(dir: string, keep: number): void {
  const backups = readdirSync(dir).filter((name) => BACKUP_NAME.test(name)).sort();
  for (const old of backups.slice(0, Math.max(0, backups.length - keep))) rmSync(join(dir, old));
}
