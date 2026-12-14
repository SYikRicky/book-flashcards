import type Database from "better-sqlite3";

/** Switches a chapter in or out of the daily review: off keeps its new cards from being introduced; cards already learned stay due. */
export function setChapterInReview(db: Database.Database, bookId: string, chapter: number, enabled: boolean): void {
  db.prepare(
    "insert into chapter_review (book_id, chapter, enabled) values (?, ?, ?) on conflict (book_id, chapter) do update set enabled = excluded.enabled",
  ).run(bookId, chapter, enabled ? 1 : 0);
}
