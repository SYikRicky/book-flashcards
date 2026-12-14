import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";

/** `YYYY-MM-DDTHHMMSS.sqlite`, with `-2`, `-3`... on a clash; the older `YYYY-MM-DD.sqlite` names still count. */
const BACKUP_NAME = /^\d{4}-\d{2}-\d{2}(T\d{6})?(-\d+)?\.sqlite$/;

/** Copies the live database with SQLite's online backup API to a new `<dir>/YYYY-MM-DDTHHMMSS.sqlite` (UTC); never overwrites an existing backup. */
export async function backupDb(db: Database.Database, dir: string, now: Date): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const iso = now.toISOString();
  const stamp = `${iso.slice(0, 10)}T${iso.slice(11, 19).replaceAll(":", "")}`;
  let target = join(dir, `${stamp}.sqlite`);
  for (let n = 2; existsSync(target); n++) target = join(dir, `${stamp}-${n}.sqlite`);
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
