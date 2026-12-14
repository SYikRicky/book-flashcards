import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { fromProjectRoot } from "../paths";

const DEFAULT_DIR = fromProjectRoot("src/core/db/migrations");

/** Applies each unapplied `NNN_*.sql` in name order, one transaction apiece; returns the names applied. */
export function migrate(db: Database.Database, dir = DEFAULT_DIR): string[] {
  db.exec("create table if not exists schema_migrations (name text primary key, applied_at text not null)");
  const done = new Set(db.prepare("select name from schema_migrations").pluck().all());
  const pending = readdirSync(dir)
    .filter((name) => name.endsWith(".sql") && !done.has(name))
    .sort();
  const record = db.prepare("insert into schema_migrations values (?, datetime('now'))");
  for (const name of pending) {
    db.transaction(() => {
      db.exec(readFileSync(join(dir, name), "utf8"));
      record.run(name);
    })();
  }
  return pending;
}
