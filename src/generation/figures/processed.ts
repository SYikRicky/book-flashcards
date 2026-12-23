import type Database from "better-sqlite3";

/** Paths of the chapter's figures the generator has already looked at, with or without a card to show for it. */
export function listProcessedFigures(db: Database.Database, bookId: string, chapter: number): Set<string> {
  return new Set(db.prepare("select figure_path from processed_figures where book_id = ? and chapter = ?").pluck().all(bookId, chapter) as string[]);
}

export function markFigureProcessed(db: Database.Database, bookId: string, chapter: number, figurePath: string): void {
  db.prepare("insert or ignore into processed_figures (book_id, chapter, figure_path) values (?, ?, ?)").run(bookId, chapter, figurePath);
}

/** Forgets a chapter's processed figures, for when its cards are deleted to be generated again. */
export function clearProcessedFigures(db: Database.Database, bookId: string, chapter: number): void {
  db.prepare("delete from processed_figures where book_id = ? and chapter = ?").run(bookId, chapter);
}
