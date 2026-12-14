import { describe, expect, it } from "vitest";
import type { Block, Chapter } from "../../../src/cards";
import { splitIntoWindows } from "../../../src/generation";

const para = (text: string, page: number, extra: Partial<Block> = {}): Block => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1], ...extra });
const head = (text: string, page: number): Block => para(text, page, { type: "heading", level: 1 } as Partial<Block>);
const long = (page: number, chars = 1300): Block => para("x".repeat(chars), page);
const chapter = (blocks: Block[]): Chapter => ({ number: 1, title: "T", blocks });
const texts = (windows: { blocks: Block[] }[]) => windows.map((w) => w.blocks.map((b) => b.text.slice(0, 6)));

describe("splitIntoWindows", () => {
  it("breaks at a heading once the window holds enough text", () => {
    const blocks = [head("Intro", 1), long(1), long(1), head("Second", 2), long(2), long(2), long(2)];
    const windows = splitIntoWindows(chapter(blocks));
    expect(windows).toHaveLength(2);
    expect(windows[1]?.blocks[0]?.text).toBe("Second");
  });

  it("does not break at a heading while the window is still small", () => {
    const windows = splitIntoWindows(chapter([head("A", 1), para("short", 1), head("B", 1), para("short too", 1), long(2), long(2)]));
    expect(windows).toHaveLength(1);
  });

  it("does not let a false heading (ends with a colon, or a bare USER/SYSTEM label) split a window", () => {
    for (const text of ["User prompt:", "USER", "SYSTEM"]) {
      const windows = splitIntoWindows(chapter([long(1), long(1), long(1), head(text, 2), long(2), long(2), long(2)]));
      expect(windows, text).toHaveLength(1);
    }
  });

  it("forces a break after five distinct pages even without headings", () => {
    const blocks = Array.from({ length: 12 }, (_, i) => long(i + 1));
    const windows = splitIntoWindows(chapter(blocks));
    expect(windows.map((w) => new Set(w.blocks.map((b) => b.page)).size)).toEqual([5, 5, 2]);
  });

  it("merges a trailing sliver into the previous window", () => {
    const blocks = Array.from({ length: 5 }, (_, i) => long(i + 1));
    const withTail = [...blocks, para("tiny tail", 6)];
    const windows = splitIntoWindows(chapter(withTail));
    expect(windows).toHaveLength(1);
    expect(windows[0]?.blocks.at(-1)?.text).toBe("tiny tail");
  });

  it("keeps a substantial trailing window", () => {
    const blocks = [...Array.from({ length: 5 }, (_, i) => long(i + 1)), long(6), long(6)];
    expect(splitIntoWindows(chapter(blocks))).toHaveLength(2);
  });

  it("captures the outline: the headings inside each window, without false ones", () => {
    const blocks = [head("Intro", 1), long(1), long(1), head("User prompt:", 1), head("Second", 2), long(2), long(2), long(2)];
    const windows = splitIntoWindows(chapter(blocks));
    expect(windows.map((w) => w.outline)).toEqual([["Intro"], ["Second"]]);
  });

  it("gives each substantive section its own window, even when the window is small", () => {
    const blocks = [head("One", 1), long(1, 600), head("Two", 1), long(1, 600), head("Three", 2), long(2, 900)];
    expect(splitIntoWindows(chapter(blocks)).map((w) => w.outline)).toEqual([["One"], ["Two"], ["Three"]]);
  });

  it("counts a heading as a section only once enough text sits under it", () => {
    const blocks = [head("Real", 1), long(1, 600), head("Stub", 1), para("two lines", 1), head("Real too", 1), long(1, 700)];
    expect(splitIntoWindows(chapter(blocks))[0]?.sections).toBe(2);
  });

  it("reports each window's size in characters", () => {
    const [window] = splitIntoWindows(chapter([long(1, 1000), long(1, 500)]));
    expect(window?.chars).toBe(1500);
  });

  it("never splits a block, keeps page order, and includes figures with their captions", () => {
    const figure = para("", 2, { type: "figure", caption: "Fig. 1 Tides", figure_path: "figures/f1.png" });
    const blocks = [long(2), long(1), figure];
    const windows = splitIntoWindows(chapter(blocks));
    expect(windows.flatMap((w) => w.blocks.map((b) => b.page))).toEqual([1, 2, 2]);
    expect(windows.flatMap((w) => w.blocks)).toContain(figure);
    expect(windows[0]?.chars).toBeGreaterThanOrEqual("Fig. 1 Tides".length);
  });

  it("is pure and deterministic, and returns nothing for an empty chapter", () => {
    const blocks = [head("A", 1), long(1), long(1), head("B", 2), long(2), long(2)];
    expect(texts(splitIntoWindows(chapter(blocks)))).toEqual(texts(splitIntoWindows(chapter(blocks))));
    expect(splitIntoWindows(chapter([]))).toEqual([]);
  });
});
