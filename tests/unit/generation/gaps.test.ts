import { describe, expect, it } from "vitest";
import type { Block, Chapter } from "../../../src/cards";
import { buildGapWindow, findUncoveredSections } from "../../../src/generation";

const para = (text: string, page: number): Block => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });
const head = (text: string, page: number): Block => ({ type: "heading", text, page, bbox: [0, 0, 1, 1] });
const body = (tag: string, page: number, chars = 450) => para(`${tag} `.repeat(Math.ceil(chars / (tag.length + 1))).trim(), page);
const chapter = (blocks: Block[]): Chapter => ({ number: 1, title: "T", blocks });
const cardOn = (block: Block) => ({ source_page: block.page, quote: block.text });

describe("findUncoveredSections", () => {
  const a = body("alpha", 1);
  const b = body("bravo", 2);
  const c = body("charlie", 2);
  const blocks = [head("Alpha", 1), a, head("Bravo", 2), b, head("Charlie", 2), c];

  it("returns the substantive sections that no card quotes from", () => {
    const uncovered = findUncoveredSections(chapter(blocks), [cardOn(a)]);
    expect(uncovered.map((s) => s.heading)).toEqual(["Bravo", "Charlie"]);
  });

  it("returns nothing when every substantive section has a card", () => {
    expect(findUncoveredSections(chapter(blocks), [cardOn(a), cardOn(b), cardOn(c)])).toEqual([]);
  });

  it("ignores short sections (under 400 characters of text)", () => {
    const short = [head("Stub", 1), para("two lines only", 1), head("Real", 1), body("real", 1)];
    expect(findUncoveredSections(chapter(short), []).map((s) => s.heading)).toEqual(["Real"]);
  });

  it("ignores false headings such as `User prompt:`", () => {
    const blocks2 = [head("Real", 1), body("one", 1), head("User prompt:", 1), body("two", 1)];
    const sections = findUncoveredSections(chapter(blocks2), []);
    expect(sections).toHaveLength(1);
    expect(sections[0]?.blocks).toHaveLength(4);
  });

  it("treats two sections with the same title as distinct, by position", () => {
    const first = body("first", 1);
    const second = body("second", 2);
    const dup = [head("Same", 1), first, head("Same", 2), second];
    const uncovered = findUncoveredSections(chapter(dup), [cardOn(first)]);
    expect(uncovered).toHaveLength(1);
    expect(uncovered[0]?.blocks).toContain(second);
  });

  it("matches a card to the section whose block holds its quote, even on a page shared with another section", () => {
    const shared = [head("Xray", 5), body("xray", 5), head("Yankee", 5), body("yankee", 5)];
    const uncovered = findUncoveredSections(chapter(shared), [cardOn(shared[3] as Block)]);
    expect(uncovered.map((s) => s.heading)).toEqual(["Xray"]);
  });

  it("matches a quote that differs only in whitespace", () => {
    const uncovered = findUncoveredSections(chapter(blocks), [{ source_page: 1, quote: a.text.replace(" ", "  ") }]);
    expect(uncovered.map((s) => s.heading)).toEqual(["Bravo", "Charlie"]);
  });

  it("is pure: the same input gives the same output and the chapter is not changed", () => {
    const before = JSON.stringify(blocks);
    expect(findUncoveredSections(chapter(blocks), [])).toEqual(findUncoveredSections(chapter(blocks), []));
    expect(JSON.stringify(blocks)).toBe(before);
  });
});

describe("buildGapWindow", () => {
  it("makes one window for the section, outline = its heading, quota 1-2", () => {
    const blocks = [head("Only this", 1), body("text", 1)];
    const [section] = findUncoveredSections(chapter(blocks), []);
    const window = buildGapWindow(section!);
    expect(window.blocks).toEqual(blocks);
    expect(window.outline).toEqual(["Only this"]);
    expect(window.quota).toEqual({ min: 1, max: 2 });
  });
});
