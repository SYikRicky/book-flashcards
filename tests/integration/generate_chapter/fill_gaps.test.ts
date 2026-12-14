import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { importBook } from "../../../src/books";
import { insertCard, listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { type CandidateCard, type CardGenerator, type GenerateRequest, fillGaps, generateChapter } from "../../../src/generation";

const filler = (tag: string) => `${tag} `.repeat(Math.ceil(450 / (tag.length + 1))).trim();
const block = (type: string, text: string, page: number) => ({ type, text, page, bbox: [0, 0, 1, 1] });
const blocks = [
  block("heading", "Alpha", 1),
  block("paragraph", filler("alpha"), 1),
  block("heading", "Bravo", 2),
  block("paragraph", filler("bravo"), 2),
  block("heading", "Charlie", 3),
  block("paragraph", filler("charlie"), 3),
];
const cardFor = (text: string, page: number, front: string): CandidateCard => ({ type: "qa", front, back: "答案", source_page: page, quote: text, tags: [] });

class Fake implements CardGenerator {
  requests: GenerateRequest[] = [];
  constructor(private readonly respond: (req: GenerateRequest) => CandidateCard[]) {}
  async generate(req: GenerateRequest) {
    this.requests.push(req);
    return this.respond(req);
  }
}
/** Answers a request with one card quoting the first paragraph it was given. */
const quoteFirst = (req: GenerateRequest) => {
  const p = req.blocks.find((b) => b.type === "paragraph")!;
  return [cardFor(p.text, p.page, `關於 ${req.outline.join("/")}？`)];
};

let db: Database.Database;
beforeEach(async () => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  const dir = join(mkdtempSync(join(tmpdir(), "gap-")), "book");
  mkdirSync(dir);
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "T", blocks }));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ title: "B", page_count: 3, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }));
  await importBook(db, dir);
});

describe("fillGaps", () => {
  it("runs one window per uncovered section and stores the cards", async () => {
    const generator = new Fake(quoteFirst);
    const result = await fillGaps(db, generator, "book", 1);
    expect(generator.requests.map((r) => r.outline)).toEqual([["Alpha"], ["Bravo"], ["Charlie"]]);
    expect(generator.requests.every((r) => r.cardsPerWindow.min === 1 && r.cardsPerWindow.max === 2)).toBe(true);
    expect(result.inserted).toBe(3);
    expect(listCards(db, { bookId: "book" })).toHaveLength(3);
  });

  it("is idempotent: a second run finds nothing to fill and calls no generator", async () => {
    await fillGaps(db, new Fake(quoteFirst), "book", 1);
    const again = new Fake(quoteFirst);
    const result = await fillGaps(db, again, "book", 1);
    expect(again.requests).toEqual([]);
    expect(result.inserted).toBe(0);
  });

  it("only fills the sections that have no card and leaves existing cards untouched", async () => {
    await insertCard(db, { ...cardFor(blocks[1]!.text, 1, "舊卡？"), book_id: "book", chapter: 1 });
    const before = listCards(db, { bookId: "book" });
    const generator = new Fake(quoteFirst);
    await fillGaps(db, generator, "book", 1);
    expect(generator.requests.map((r) => r.outline)).toEqual([["Bravo"], ["Charlie"]]);
    expect(listCards(db, { bookId: "book" }).slice(0, 1)).toEqual(before);
  });

  it("does not store a gap card the validator rejects, and reports it", async () => {
    const bad = new Fake(() => [cardFor("not in the book", 1, "壞卡？")]);
    const result = await fillGaps(db, bad, "book", 1);
    expect(result.inserted).toBe(0);
    expect(result.rejected.length).toBeGreaterThan(0);
    expect(listCards(db, { bookId: "book" })).toHaveLength(0);
  });

  it("stores at most the section's quota and skips duplicate fronts", async () => {
    const same = new Fake((req) => {
      const p = req.blocks.find((b) => b.type === "paragraph")!;
      return [cardFor(p.text, p.page, "同一條問題？"), cardFor(p.text, p.page, "第二條？"), cardFor(p.text, p.page, "第三條？")];
    });
    const result = await fillGaps(db, same, "book", 1);
    expect(listCards(db, { bookId: "book" }).filter((c) => c.source_page === 1)).toHaveLength(2);
    expect(result.skippedDuplicates).toBeGreaterThan(0);
  });
});

describe("generateChapter runs the gap fill as its last step", () => {
  it("fills the section the main pass missed and reports gapFilled", async () => {
    // main pass: only quote from Alpha, whatever the window; gap pass: quote from the section it is given
    const generator = new Fake((req) => (req.outline.length === 1 && req.cardsPerWindow.max === 2 ? quoteFirst(req) : [cardFor(blocks[1]!.text, 1, `主 ${req.outline.length}？`)]));
    const result = await generateChapter(db, generator, "book", 1);
    expect(result.gapFilled).toBeGreaterThan(0);
    const pages = new Set(listCards(db, { bookId: "book" }).map((c) => c.source_page));
    expect(pages).toEqual(new Set([1, 2, 3]));
  });
});
