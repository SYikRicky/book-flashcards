import { readFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type Database from "better-sqlite3";
import { loadChapter } from "../cards";

interface Manifest {
  title: string;
  page_count: number;
  extraction_version: string;
  chapters: { number: number; file: string }[];
}


/** Upserts a book (id = directory name) and its chapters from an extractor output directory; never touches cards. */
export async function importBook(
  db: Database.Database,
  extractedDir: string,
): Promise<{ bookId: string; chapterCount: number }> {
  const dir = resolve(extractedDir);
  const bookId = basename(dir);
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as Manifest;
  const loaded = await Promise.all(
    manifest.chapters.map(async (entry) => {
      const path = join(dir, entry.file);
      return { path, chapter: await loadChapter(path) };
    }),
  );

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
    for (const { path, chapter } of loaded) {
      const pages = chapter.blocks.map((block) => block.page);
      const [first, last] = pages.length ? [Math.min(...pages), Math.max(...pages)] : [0, 0];
      upsertChapter.run(bookId, chapter.number, chapter.title, path, first, last);
      ensureStatus.run(bookId, chapter.number);
    }
  })();

  return { bookId, chapterCount: loaded.length };
}
