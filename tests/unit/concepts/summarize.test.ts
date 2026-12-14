import { describe, expect, it } from "vitest";
import type { Card } from "../../../src/cards";
import { buildConceptEntry } from "../../../src/concepts";

const card = (over: Partial<Card>): Card => ({
  id: "1", book_id: "sea", chapter: 2, type: "qa", front: "f", back: "b", source_page: 4, quote: "q", tags: [], created_at: "2026-12-14T00:00:00.000Z", ...over,
});
const BOOK = { id: "sea", title: "The Sea and the Sky" };
const CHAPTER = { number: 2, title: "Winds" };

describe("buildConceptEntry", () => {
  it("has a stable id and a title naming the book and chapter", () => {
    const entry = buildConceptEntry(BOOK, CHAPTER, [card({})]);
    expect(entry.id).toBe("book:sea/chapter:2");
    expect(entry.title).toBe("The Sea and the Sky — Chapter 2: Winds");
  });

  it("writes one line per card, in the given order, with page and quote", () => {
    const entry = buildConceptEntry(BOOK, CHAPTER, [
      card({ id: "1", front: "What lifts warm air?", back: "It is lighter than cool air.", source_page: 4, quote: "Warm air rises." }),
      card({ id: "2", front: "Second?", back: "Two.", source_page: 7, quote: "Another sentence." }),
    ]);
    expect(entry.text).toBe(
      [
        "The Sea and the Sky — Chapter 2: Winds",
        "",
        '- What lifts warm air? → It is lighter than cool air. (p.4: "Warm air rises.")',
        '- Second? → Two. (p.7: "Another sentence.")',
      ].join("\n"),
    );
  });

  it("keeps Chinese text and cloze syntax as written", () => {
    const entry = buildConceptEntry(BOOK, CHAPTER, [card({ type: "cloze", front: "月球嘅{{c1::引力}}拉動海水。", back: "引力", quote: "月球嘅引力拉動海水。" })]);
    expect(entry.text).toContain('- 月球嘅{{c1::引力}}拉動海水。 → 引力 (p.4: "月球嘅引力拉動海水。")');
  });

  it("is deterministic and only mentions the cards it is given (deleted cards are absent)", () => {
    const kept = [card({ id: "1", front: "kept" })];
    expect(buildConceptEntry(BOOK, CHAPTER, kept)).toEqual(buildConceptEntry(BOOK, CHAPTER, kept));
    expect(buildConceptEntry(BOOK, CHAPTER, kept).text).not.toContain("deleted");
  });

  it("collapses line breaks inside a field so each card stays on one line", () => {
    const entry = buildConceptEntry(BOOK, CHAPTER, [card({ front: "a\nb", back: "c\r\nd", quote: "e\nf" })]);
    expect(entry.text.split("\n").filter((line) => line.startsWith("- "))).toEqual(['- a b → c d (p.4: "e f")']);
  });
});
