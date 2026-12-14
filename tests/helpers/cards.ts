import type Database from "better-sqlite3";

export interface SeedCard {
  id: string;
  chapter?: number;
  type?: "qa" | "cloze";
  front: string;
  back: string;
  tags?: string[];
  page?: number;
  quote?: string;
  figure?: string;
}

/** A book with the given cards, inserted directly (no chapter file needed). */
export function seedBook(db: Database.Database, bookId: string, cards: SeedCard[], sourceDir = "/x"): void {
  db.prepare("insert into books (id, title, page_count, extraction_version, source_dir) values (?, ?, 9, 't', ?)").run(bookId, bookId, sourceDir);
  for (const chapter of new Set(cards.map((c) => c.chapter ?? 1))) {
    db.prepare("insert into chapters (book_id, number, title, path, first_page, last_page) values (?, ?, 't', '/x', 1, 9)").run(bookId, chapter);
    db.prepare("insert into chapter_status (book_id, number) values (?, ?)").run(bookId, chapter);
  }
  cards.forEach((card, i) => {
    db.prepare(
      `insert into cards (id, book_id, chapter, type, front, back, source_page, quote, figure_path, tags, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      card.id, bookId, card.chapter ?? 1, card.type ?? "qa", card.front, card.back, card.page ?? 1, card.quote ?? "q",
      card.figure ?? null, JSON.stringify(card.tags ?? []), `2026-12-14T00:00:0${i}.000Z`,
    );
  });
}
