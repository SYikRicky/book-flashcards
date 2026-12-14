import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import type { ChapterStatus } from "../books";

export interface LibraryBook {
  id: string;
  title: string;
  chapterCount: number;
  cardCount: number;
}

export interface ChapterOverview {
  number: number;
  title: string;
  status: ChapterStatus;
  cardCount: number;
}

export function getLibrary(db: Database.Database): LibraryBook[] {
  return db
    .prepare(
      `select b.id, b.title,
         (select count(*) from chapters c where c.book_id = b.id) as chapterCount,
         (select count(*) from cards k where k.book_id = b.id) as cardCount
       from books b order by b.title`,
    )
    .all() as LibraryBook[];
}

export function listChapterOverview(db: Database.Database, bookId: string): ChapterOverview[] {
  return db
    .prepare(
      `select c.number, c.title, s.status,
         (select count(*) from cards k where k.book_id = c.book_id and k.chapter = c.number) as cardCount
       from chapters c join chapter_status s on s.book_id = c.book_id and s.number = c.number
       where c.book_id = ? order by c.number`,
    )
    .all(bookId) as ChapterOverview[];
}

/** Directories under `root` that hold an extractor manifest and are not in the library yet. */
export function listImportable(db: Database.Database, root: string): string[] {
  if (!existsSync(root)) return [];
  const known = new Set(db.prepare("select id from books").pluck().all());
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, "manifest.json")) && !known.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}
