import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { migrate } from "./migrate";

/** Opens (creating if needed) the app database at `FLASHCARDS_DB` or `data/flashcards.sqlite`, migrated. */
export function openDb(path = process.env.FLASHCARDS_DB ?? "data/flashcards.sqlite"): Database.Database {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}
