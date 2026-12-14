import { readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import type Database from "better-sqlite3";
import type { Chapter } from "../cards";

interface Manifest {
  title: string;
  page_count: number;
  extraction_version: string;
  chapters: { number: number; file: string }[];
}

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

/** Upserts a book (id = directory name) and its chapters from an extractor output directory; never touches cards. */
export function importBook(db: Database.Database, extractedDir: string): { bookId: string; chapters: number } {
  const dir = resolve(extractedDir);
  const bookId = basename(dir);
  const manifest = readJson<Manifest>(join(dir, "manifest.json"));

  db.transaction(() => {
    db.prepare(
      `insert into books (id, title, page_count, extraction_version, source_dir) values (?, ?, ?, ?, ?)
       on conflict (id) do update set title = excluded.title, page_count = excluded.page_count,
         extraction_version = excluded.extraction_version, source_dir = excluded.source_dir`,
    ).run(bookId, manifest.title, manifest.page_count, manifest.extraction_version, dir);

    const upsertChapter = db.prepare(
      `insert into chapters (book_id, number, title, path, first_page, last_page) values (?, ?, ?, ?, ?, ?)
       on conflict (book_id, number) do update set title = excluded.title, path = excluded.path,
         first_page = excluded.first_page, last_page = excluded.last_page`,
    );
    const ensureStatus = db.prepare("insert or ignore into chapter_status (book_id, number) values (?, ?)");
    for (const entry of manifest.chapters) {
      const path = join(dir, entry.file);
      const chapter = readJson<Chapter>(path);
      const pages = chapter.blocks.map((block) => block.page);
      upsertChapter.run(bookId, chapter.number, chapter.title, path, Math.min(...pages), Math.max(...pages));
      ensureStatus.run(bookId, chapter.number);
    }
  })();

  return { bookId, chapters: manifest.chapters.length };
}
