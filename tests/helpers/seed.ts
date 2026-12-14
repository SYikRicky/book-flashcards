import Database from "better-sqlite3";
import { migrate } from "../../src/core/db";

export function openTestDb(): Database.Database {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

/** Inserts a book with chapters 1..chapters and `perChapter` cards in each, bypassing validation. */
export function seedCards(db: Database.Database, options: { bookId?: string; chapters?: number; perChapter?: number } = {}) {
  const { bookId = "book", chapters = 1, perChapter = 12 } = options;
  db.prepare("insert or ignore into books (id, title, page_count, extraction_version, source_dir) values (?, ?, 1, 't', '/x')").run(bookId, bookId);
  const ids: string[] = [];
  for (let chapter = 1; chapter <= chapters; chapter++) {
    db.prepare("insert into chapters (book_id, number, title, path, first_page, last_page) values (?, ?, 't', '/x', 1, 1)").run(bookId, chapter);
    db.prepare("insert into chapter_status (book_id, number) values (?, ?)").run(bookId, chapter);
    for (let i = 1; i <= perChapter; i++) {
      const id = `${bookId}-c${chapter}-${String(i).padStart(3, "0")}`;
      db.prepare(
        "insert into cards (id, book_id, chapter, type, front, back, source_page, quote) values (?, ?, ?, 'qa', ?, 'a', 1, 'q')",
      ).run(id, bookId, chapter, `front ${id}`);
      ids.push(id);
    }
  }
  return ids;
}
