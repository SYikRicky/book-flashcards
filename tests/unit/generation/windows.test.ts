import { describe, expect, it } from "vitest";
import type { Block, Chapter } from "../../../src/cards";
import { splitIntoWindows } from "../../../src/generation";

const block = (text: string, page: number, extra: Partial<Block> = {}): Block => ({
  type: "paragraph",
  text,
  page,
  bbox: [0, 0, 1, 1],
  ...extra,
});
const chapter = (blocks: Block[]): Chapter => ({ number: 1, title: "T", blocks });

describe("splitIntoWindows", () => {
  it("groups blocks by six pages, in page order, never splitting a block", () => {
    const blocks = Array.from({ length: 14 }, (_, i) => block(`b${i + 1}`, i + 1));
    const windows = splitIntoWindows(chapter(blocks));
    expect(windows.map((w) => w.map((b) => b.text))).toEqual([
      ["b1", "b2", "b3", "b4", "b5", "b6"],
      ["b7", "b8", "b9", "b10", "b11", "b12"],
      ["b13", "b14"],
    ]);
  });

  it("keeps several blocks on one page in one window", () => {
    const windows = splitIntoWindows(chapter([block("a", 1), block("b", 1), block("c", 7)]), 1);
    expect(windows.map((w) => w.map((b) => b.text))).toEqual([["a", "b"], ["c"]]);
  });

  it("creates no empty window for a gap in page numbers", () => {
    const windows = splitIntoWindows(chapter([block("a", 1), block("z", 40)]), 1);
    expect(windows).toHaveLength(2);
  });

  it("counts distinct pages present, not page numbers", () => {
    const windows = splitIntoWindows(chapter([block("a", 10), block("b", 20), block("c", 30)]), 2);
    expect(windows.map((w) => w.length)).toEqual([2, 1]);
  });

  it("includes figure blocks with their captions", () => {
    const figure = block("", 2, { type: "figure", caption: "Fig. 1 Tides", figure_path: "figures/f1.png" });
    const [window] = splitIntoWindows(chapter([block("a", 1), figure]));
    expect(window).toContain(figure);
  });

  it("returns no windows for an empty chapter", () => {
    expect(splitIntoWindows(chapter([]))).toEqual([]);
  });
});
