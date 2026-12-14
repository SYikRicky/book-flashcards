import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteCard, insertCard, listCards, type NewCard } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { getChapter, importBook, listBooks, listChapters } from "../../../src/books";

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });
const chapters = [
  { number: 1, title: "Tides", blocks: [block("The moon pulls on the sea.", 1), block("Spring tides are large.", 2)] },
  { number: 2, title: "Winds", blocks: [block("Warm air rises.", 3)] },
];

function writeExtracted(dir: string, withExtra = false) {
  const all = withExtra ? [...chapters, { number: 3, title: "Rain", blocks: [block("Clouds form.", 4)] }] : chapters;
  mkdirSync(dir, { recursive: true });
  for (const c of all) writeFileSync(join(dir, `chapter-${c.number}.json`), JSON.stringify(c));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      title: "Sea & Sky",
      page_count: 4,
      chapters: all.map((c) => ({ number: c.number, title: c.title, file: `chapter-${c.number}.json` })),
      dropped_blocks: 0,
      extraction_version: "docling 2.0.0",
    }),
  );
}

const card = (over: Partial<NewCard> = {}): NewCard => ({
  book_id: "sea-sky",
  chapter: 1,
  type: "qa",
  front: "What pulls on the sea?",
  back: "The moon.",
  source_page: 1,
  quote: "The moon pulls on the sea.",
  tags: ["tides"],
  ...over,
});

let db: Database.Database;
let dir: string;

beforeEach(() => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  dir = join(mkdtempSync(join(tmpdir(), "extracted-")), "sea-sky");
  writeExtracted(dir);
});

describe("importBook", () => {
  it("imports one book with its chapters, page ranges and not_read status", async () => {
    await importBook(db, dir);
    expect(listBooks(db)).toMatchObject([{ id: "sea-sky", title: "Sea & Sky", page_count: 4 }]);
    expect(listChapters(db, "sea-sky")).toMatchObject([
      { number: 1, title: "Tides", first_page: 1, last_page: 2, status: "not_read" },
      { number: 2, title: "Winds", first_page: 3, last_page: 3, status: "not_read" },
    ]);
  });

  it("is idempotent, keeps cards and chapter status, and picks up new chapters", async () => {
    await importBook(db, dir);
    await insertCard(db, card());
    db.prepare("update chapter_status set status = 'read' where number = 1").run();
    writeExtracted(dir, true);
    await importBook(db, dir);
    await importBook(db, dir);
    expect(listBooks(db)).toHaveLength(1);
    expect(listChapters(db, "sea-sky").map((c) => [c.number, c.status])).toEqual([
      [1, "read"],
      [2, "not_read"],
      [3, "not_read"],
    ]);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(1);
  });

  it("re-import drops chapters that left the manifest unless they have cards", async () => {
    writeExtracted(dir, true);
    await importBook(db, dir);
    await insertCard(db, card()); // chapter 1 has a card
    writeFileSync(join(dir, "chapter-2.json"), JSON.stringify({ number: 2, title: "Winds", blocks: [block("Warm air rises.", 3)] }));
    // the new extraction has only chapters 1 and 2: 3 is stale (no cards) and goes
    writeExtracted(dir);
    expect(await importBook(db, dir)).toMatchObject({ chapterCount: 2, pruned: 1 });
    expect(listChapters(db, "sea-sky").map((c) => c.number)).toEqual([1, 2]);
    expect(db.prepare("select count(*) from chapter_status where number = 3").pluck().get()).toBe(0);
  });

  it("keeps a stale chapter that has cards", async () => {
    writeExtracted(dir, true);
    await importBook(db, dir);
    await insertCard(db, card({ chapter: 1 }));
    // chapter 1 disappears from the new manifest but its card must survive
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({ title: "Sea & Sky", page_count: 4, extraction_version: "x", chapters: [{ number: 2, title: "Winds", file: "chapter-2.json" }] }));
    expect(await importBook(db, dir)).toMatchObject({ chapterCount: 1, pruned: 1 });
    expect(listChapters(db, "sea-sky").map((c) => c.number)).toEqual([1, 2]);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(1);
  });

  it("imports a chapter with no blocks with a zero page range", async () => {
    writeFileSync(join(dir, "chapter-2.json"), JSON.stringify({ number: 2, title: "Winds", blocks: [] }));
    await importBook(db, dir);
    expect(listChapters(db, "sea-sky")[1]).toMatchObject({ number: 2, first_page: 0, last_page: 0 });
  });

  it("serves the parsed chapter from disk, or null when unknown", async () => {
    await importBook(db, dir);
    expect((await getChapter(db, "sea-sky", 2))?.title).toBe("Winds");
    expect(await getChapter(db, "sea-sky", 9)).toBeNull();
  });
});

describe("card store", () => {
  beforeEach(async () => {
    await importBook(db, dir);
  });

  it("inserts a valid card and lists it per book and per chapter", async () => {
    const result = await insertCard(db, card());
    expect(result.ok).toBe(true);
    await insertCard(db, card({ chapter: 2, source_page: 3, quote: "Warm air rises.", front: "What rises?", back: "Warm air." }));
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(2);
    expect(listCards(db, { bookId: "sea-sky", chapter: 1 })).toMatchObject([
      { type: "qa", front: "What pulls on the sea?", tags: ["tides"], source_page: 1 },
    ]);
  });

  it("rejects an invalid card with its reasons and writes nothing", async () => {
    const result = await insertCard(db, card({ quote: "The moon tugs at the ocean." }));
    expect(result).toEqual({ ok: false, reasons: [{ code: "quote_not_on_page", page: 1 }] });
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(0);
  });

  it("rejects a card for a chapter that was never imported", async () => {
    await expect(insertCard(db, card({ chapter: 7 }))).rejects.toThrow(/chapter/i);
  });

  it("deletes a card", async () => {
    const result = await insertCard(db, card());
    if (!result.ok) throw new Error("expected ok");
    expect(deleteCard(db, result.card.id)).toBe(true);
    expect(deleteCard(db, result.card.id)).toBe(false);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(0);
  });

  it("keeps existing rows when a later migration is added", async () => {
    await insertCard(db, card());
    const later = mkdtempSync(join(tmpdir(), "later-"));
    writeFileSync(join(later, "002_due.sql"), "alter table cards add column due_at text;");
    const initial = new URL("../../../src/core/db/migrations/001_init.sql", import.meta.url);
    writeFileSync(join(later, "001_init.sql"), readFileSync(initial, "utf8"));
    expect(migrate(db, later)).toEqual(["002_due.sql"]);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(1);
  });
});
