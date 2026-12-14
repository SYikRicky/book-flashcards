import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { getBookCardLanguage, importBook, listChapters, setBookCardLanguage } from "../../../src/books";
import { insertCard, listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { type CandidateCard, type CardGenerator, type GenerateRequest, generateChapter } from "../../../src/generation";

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });
const blocks = [
  block("The moon pulls on the sea.", 1),
  block("Spring tides are large.", 2),
  ...[3, 4, 5, 6, 7].map((page) => block(`Filler paragraph ${page}. ${"z".repeat(450)}`, page)),
  block("Warm air rises.", 8),
];

const good = (front: string, quote: string, page: number): CandidateCard => ({
  type: "qa",
  front,
  back: "答案",
  source_page: page,
  quote,
  tags: [],
});
const moon = good("月亮拉動什麼？", "The moon pulls on the sea.", 1);
const spring = good("大潮是怎樣的？", "Spring tides are large.", 2);
const air = good("暖空氣會怎樣？", "Warm air rises.", 8);

class FakeGenerator implements CardGenerator {
  requests: GenerateRequest[] = [];
  constructor(private readonly respond: (req: GenerateRequest, call: number) => CandidateCard[]) {}
  async generate(req: GenerateRequest) {
    this.requests.push(req);
    return this.respond(req, this.requests.length);
  }
}
const byWindow = (req: GenerateRequest) => (req.blocks.some((b) => b.page === 8) ? [air] : [moon, spring]);

let db: Database.Database;
beforeEach(async () => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  const dir = join(mkdtempSync(join(tmpdir(), "gen-")), "sea-sky");
  mkdirSync(dir);
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks }));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ title: "Sea", page_count: 8, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }),
  );
  await importBook(db, dir);
});

describe("card language (D47)", () => {
  it("follows the book: an English book asks for English", async () => {
    const generator = new FakeGenerator(byWindow);
    await generateChapter(db, generator, "sea-sky", 1);
    expect(generator.requests.every((r) => r.language === "en")).toBe(true);
  });

  it("uses the per-book override when one is set, in the main pass and the retry", async () => {
    setBookCardLanguage(db, "sea-sky", "zh-HK");
    expect(getBookCardLanguage(db, "sea-sky")).toBe("zh-HK");
    const fake = { ...moon, quote: "The moon tugs at the ocean." };
    const generator = new FakeGenerator((req) => (req.fixes ? [moon] : [fake]));
    await generateChapter(db, generator, "sea-sky", 1);
    expect(generator.requests.length).toBeGreaterThan(1);
    expect(generator.requests.every((r) => r.language === "zh-HK")).toBe(true);
  });
});

describe("generateChapter", () => {
  it("inserts valid cards from every window and marks the chapter generated", async () => {
    const result = await generateChapter(db, new FakeGenerator(byWindow), "sea-sky", 1);
    expect(result).toEqual({ inserted: 3, rejected: [], skippedDuplicates: 0, skippedOverCap: 0, gapFilled: 0, gapSections: [] });
    expect(listCards(db, { bookId: "sea-sky", chapter: 1 })).toHaveLength(3);
    expect(listChapters(db, "sea-sky")[0]?.status).toBe("generated");
  });

  it("sends the window blocks, the title and a per-window card budget", async () => {
    const generator = new FakeGenerator(byWindow);
    await generateChapter(db, generator, "sea-sky", 1);
    expect(generator.requests).toHaveLength(2);
    expect(generator.requests[0]).toMatchObject({ chapterTitle: "Tides", language: "en" });
    expect(generator.requests[0]?.cardsPerWindow.max).toBeGreaterThanOrEqual(1);
  });

  it("rejects a fabricated quote with its reasons and does not store it", async () => {
    const fake = { ...moon, quote: "The moon tugs at the ocean." };
    const result = await generateChapter(db, new FakeGenerator((req) => (req.blocks.some((b) => b.page === 8) ? [] : [fake])), "sea-sky", 1);
    expect(result.inserted).toBe(0);
    expect(result.rejected).toEqual([{ card: fake, reasons: [{ code: "quote_not_on_page", page: 1 }] }]);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(0);
  });

  it("retries only the failed items once, and keeps the fixed card", async () => {
    const fake = { ...moon, quote: "The moon tugs at the ocean." };
    const generator = new FakeGenerator((req, call) => {
      if (req.fixes) return [moon];
      return call === 1 ? [fake, spring] : [];
    });
    const result = await generateChapter(db, generator, "sea-sky", 1);
    expect(result).toEqual({ inserted: 2, rejected: [], skippedDuplicates: 0, skippedOverCap: 0, gapFilled: 0, gapSections: [] });
    const retry = generator.requests.find((r) => r.fixes);
    expect(retry?.fixes).toEqual([{ card: fake, reasons: [{ code: "quote_not_on_page", page: 1 }] }]);
    expect(generator.requests.filter((r) => r.fixes)).toHaveLength(1);
  });

  it("ignores extra cards a retry returns beyond the items it was given", async () => {
    const fake = { ...moon, quote: "The moon tugs at the ocean." };
    const generator = new FakeGenerator((req, call) => {
      if (req.fixes) return [moon, spring];
      return call === 1 ? [fake] : [];
    });
    const result = await generateChapter(db, generator, "sea-sky", 1);
    expect(result.inserted).toBe(1);
    expect(listCards(db, { bookId: "sea-sky" }).map((c) => c.front)).toEqual([moon.front]);
  });

  it("sends each window its card quota and its outline", async () => {
    const generator = new FakeGenerator(() => []);
    await generateChapter(db, generator, "sea-sky", 1);
    for (const request of generator.requests) {
      expect(request.cardsPerWindow.max).toBeGreaterThanOrEqual(1);
      expect(request.cardsPerWindow.min).toBeLessThanOrEqual(request.cardsPerWindow.max);
      expect(request.outline).toEqual([]); // this chapter has no headings
    }
  });

  it("holds the quotas of a chapter to its length (about 0.85 cards per page, never above 50)", async () => {
    const generator = new FakeGenerator(() => []);
    await generateChapter(db, generator, "sea-sky", 1);
    const total = generator.requests.reduce((sum, r) => sum + r.cardsPerWindow.max, 0);
    expect(total).toBeLessThanOrEqual(Math.min(50, Math.ceil(8 * 0.85)));
  });

  it("counts only new cards against the cap of 50: 38 kept cards do not use up room", async () => {
    for (let i = 0; i < 38; i++) await insertCard(db, { ...moon, front: `舊卡${i}？`, book_id: "sea-sky", chapter: 1 });
    const many = Array.from({ length: 5 }, (_, i) => ({ ...moon, front: `新卡${i}？` }));
    const generator = new FakeGenerator(() => many);
    const result = await generateChapter(db, generator, "sea-sky", 1);
    const quotaTotal = generator.requests.reduce((sum, r) => sum + r.cardsPerWindow.max, 0);
    expect(result.inserted).toBe(quotaTotal);
    expect(result.skippedOverCap).toBe(0);
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(38 + quotaTotal);
  });

  it("stores no more cards from a window than its quota, even if the generator returns extra", async () => {
    const generator = new FakeGenerator((req) => Array.from({ length: 9 }, (_, i) => ({ ...moon, front: `卡${req.blocks[0]?.page}-${i}？` })));
    const result = await generateChapter(db, generator, "sea-sky", 1);
    const quotaTotal = generator.requests.reduce((sum, r) => sum + r.cardsPerWindow.max, 0);
    expect(result.inserted).toBe(quotaTotal);
  });

  it("skips a front that an earlier window of the same run already produced", async () => {
    const result = await generateChapter(db, new FakeGenerator(() => [moon]), "sea-sky", 1);
    expect(result.inserted).toBe(1);
    expect(result.skippedDuplicates).toBe(1);
  });

  it("keeps existing cards and adds only new ones on a re-run", async () => {
    await generateChapter(db, new FakeGenerator(() => [moon]), "sea-sky", 1);
    const before = listCards(db, { bookId: "sea-sky" });
    const result = await generateChapter(db, new FakeGenerator(() => [moon, spring]), "sea-sky", 1);
    expect(result.inserted).toBe(1);
    expect(listCards(db, { bookId: "sea-sky" }).slice(0, 1)).toEqual(before);
  });

  it("reports items still invalid after the retry as rejected", async () => {
    const fake = { ...moon, quote: "still made up" };
    const result = await generateChapter(db, new FakeGenerator((req) => (req.blocks.some((b) => b.page === 8) ? [] : [fake])), "sea-sky", 1);
    expect(result.rejected).toHaveLength(1);
    expect(result.inserted).toBe(0);
  });

  it("skips duplicates on a second run, leaving kept cards untouched", async () => {
    await generateChapter(db, new FakeGenerator(byWindow), "sea-sky", 1);
    const before = listCards(db, { bookId: "sea-sky" });
    const again = await generateChapter(db, new FakeGenerator(byWindow), "sea-sky", 1);
    expect(again).toEqual({ inserted: 0, rejected: [], skippedDuplicates: 3, skippedOverCap: 0, gapFilled: 0, gapSections: [] });
    expect(listCards(db, { bookId: "sea-sky" })).toEqual(before);
  });

  it("dedupes by normalised front, ignoring whitespace differences", async () => {
    await generateChapter(db, new FakeGenerator(() => [moon]), "sea-sky", 1);
    const spaced = { ...moon, front: "  月亮拉動什麼？ " };
    const result = await generateChapter(db, new FakeGenerator((req) => (req.blocks.some((b) => b.page === 8) ? [] : [spaced])), "sea-sky", 1);
    expect(result.skippedDuplicates).toBe(1);
  });

  it("calls onProgress once per window", async () => {
    const seen: unknown[] = [];
    await generateChapter(db, new FakeGenerator(byWindow), "sea-sky", 1, { onProgress: (p) => seen.push(p) });
    expect(seen).toEqual([
      { window: 1, windows: 2, inserted: 2 },
      { window: 2, windows: 2, inserted: 3 },
    ]);
  });

  it("throws for a chapter that was never imported", async () => {
    await expect(generateChapter(db, new FakeGenerator(byWindow), "sea-sky", 9)).rejects.toThrow(/chapter/i);
  });
});
