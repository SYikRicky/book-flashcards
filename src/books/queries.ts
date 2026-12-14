import type Database from "better-sqlite3";
import { type Chapter, loadChapter } from "../cards";
import type { Book, ChapterRow, ChapterStatus } from "./types";

const CHAPTER_SELECT = `select c.book_id, c.number, c.title, c.path, c.first_page, c.last_page, s.status
  from chapters c join chapter_status s on s.book_id = c.book_id and s.number = c.number`;

export function listBooks(db: Database.Database): Book[] {
  return db.prepare("select id, title, page_count, extraction_version from books order by title").all() as Book[];
}

export function listChapters(db: Database.Database, bookId: string): ChapterRow[] {
  return db.prepare(`${CHAPTER_SELECT} where c.book_id = ? order by c.number`).all(bookId) as ChapterRow[];
}

/** Returns the parsed chapter JSON from disk, or null if the chapter was never imported. */
export async function getChapter(db: Database.Database, bookId: string, number: number): Promise<Chapter | null> {
  const row = db.prepare("select path from chapters where book_id = ? and number = ?").get(bookId, number) as
    | { path: string }
    | undefined;
  return row ? loadChapter(row.path) : null;
}

export function setChapterStatus(db: Database.Database, bookId: string, number: number, status: ChapterStatus): void {
  db.prepare("update chapter_status set status = ? where book_id = ? and number = ?").run(status, bookId, number);
}

/** Directory the book was imported from, or null for an unknown book. */
export function getBookDir(db: Database.Database, bookId: string): string | null {
  const row = db.prepare("select source_dir from books where id = ?").get(bookId) as { source_dir: string } | undefined;
  return row?.source_dir ?? null;
}

/** Moves a chapter from `not_read` to `read`; a chapter already read or generated is left alone. */
export function markChapterRead(db: Database.Database, bookId: string, number: number): void {
  db.prepare("update chapter_status set status = 'read' where book_id = ? and number = ? and status = 'not_read'").run(bookId, number);
}
