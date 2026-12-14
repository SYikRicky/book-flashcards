import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { loadChapter } from "./load";
import type { Card, CardError, NewCard } from "./types";
import { validateCard } from "./validate";

type CardRow = Omit<Card, "tags" | "figure_path"> & { tags: string; figure_path: string | null };

const toCard = ({ figure_path, tags, ...row }: CardRow): Card => ({
  ...row,
  ...(figure_path ? { figure_path } : {}),
  tags: JSON.parse(tags) as string[],
});

/** Validates against the chapter on disk (D25) and stores the card; an invalid card writes nothing. */
export async function insertCard(
  db: Database.Database,
  card: NewCard,
): Promise<{ ok: true; card: Card } | { ok: false; reasons: CardError[] }> {
  const row = db.prepare("select path from chapters where book_id = ? and number = ?").get(card.book_id, card.chapter) as
    | { path: string }
    | undefined;
  if (!row) throw new Error(`Unknown chapter ${card.chapter} of book ${card.book_id}`);

  const result = validateCard(card, await loadChapter(row.path));
  if (!result.ok) return result;

  const id = randomUUID();
  db.prepare(
    `insert into cards (id, book_id, chapter, type, front, back, source_page, quote, figure_path, tags)
     values (@id, @book_id, @chapter, @type, @front, @back, @source_page, @quote, @figure_path, @tags)`,
  ).run({ ...card, id, figure_path: card.figure_path ?? null, tags: JSON.stringify(card.tags) });
  return { ok: true, card: toCard(db.prepare("select * from cards where id = ?").get(id) as CardRow) };
}

export function listCards(db: Database.Database, filter: { bookId: string; chapter?: number }): Card[] {
  const rows = db
    .prepare("select * from cards where book_id = @bookId and (@chapter is null or chapter = @chapter) order by created_at, rowid")
    .all({ bookId: filter.bookId, chapter: filter.chapter ?? null }) as CardRow[];
  return rows.map(toCard);
}

/** Returns true if a card was removed. */
export function deleteCard(db: Database.Database, id: string): boolean {
  return db.prepare("delete from cards where id = ?").run(id).changes > 0;
}
