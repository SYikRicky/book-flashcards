import type Database from "better-sqlite3";

/** One card of a book, as exported (tags already parsed). */
export interface ExportCard {
  id: string;
  type: "qa" | "cloze";
  front: string;
  back: string;
  tags: string[];
  sourcePage: number;
  quote: string;
  figurePath: string | null;
}

export interface ExportBook {
  id: string;
  title: string;
  sourceDir: string;
  cards: ExportCard[];
}

interface CardRow {
  id: string;
  type: "qa" | "cloze";
  front: string;
  back: string;
  tags: string;
  source_page: number;
  quote: string;
  figure_path: string | null;
}

/** Loads a book and its cards in reading order (chapter, then creation time). */
export function getExportBook(db: Database.Database, bookId: string): ExportBook {
  const book = db.prepare("select id, title, source_dir from books where id = ?").get(bookId) as
    | { id: string; title: string; source_dir: string }
    | undefined;
  if (!book) throw new Error(`Unknown book ${bookId}`);
  const rows = db
    .prepare("select id, type, front, back, tags, source_page, quote, figure_path from cards where book_id = ? order by chapter, created_at, id")
    .all(bookId) as CardRow[];
  return {
    id: book.id,
    title: book.title,
    sourceDir: book.source_dir,
    cards: rows.map((row) => ({
      id: row.id,
      type: row.type,
      front: row.front,
      back: row.back,
      tags: JSON.parse(row.tags) as string[],
      sourcePage: row.source_page,
      quote: row.quote,
      figurePath: row.figure_path,
    })),
  };
}
