import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makePng } from "../../../e2e/png";
import type { Block, Chapter } from "../../../src/cards";
import { listEligibleFigures, neighbouringParagraphs, readPngSize } from "../../../src/generation";

const bbox: Block["bbox"] = [0, 0, 1, 1];
const figure = (name: string, caption?: string): Block => ({ type: "figure", text: caption ?? "", page: 1, bbox, figure_path: `figures/${name}.png`, ...(caption === undefined ? {} : { caption }) });
const paragraph = (text: string): Block => ({ type: "paragraph", text, page: 1, bbox });
const chapter = (...blocks: Block[]): Chapter => ({ number: 1, title: "T", blocks });
const paths = (blocks: Block[]) => blocks.map((block) => block.figure_path);

describe("listEligibleFigures", () => {
  const sizes: Record<string, { width: number; height: number }> = {
    "figures/diagram.png": { width: 700, height: 300 },
    "figures/edge.png": { width: 150, height: 150 },
    "figures/icon.png": { width: 90, height: 90 },
    "figures/strip.png": { width: 700, height: 149 },
  };
  const sizeOf = (path: string) => sizes[path] ?? null;

  it("keeps captioned figures of at least 150 px on both sides", () => {
    const blocks = [figure("diagram", "Figure 1"), figure("edge", "Figure 2"), figure("icon", "Figure 3"), figure("strip", "Figure 4")];
    expect(paths(listEligibleFigures(chapter(...blocks), sizeOf))).toEqual(["figures/diagram.png", "figures/edge.png"]);
  });

  it("skips figures without a caption, without a path, or whose PNG is missing", () => {
    const noPath: Block = { type: "figure", text: "Figure 9", caption: "Figure 9", page: 1, bbox };
    expect(listEligibleFigures(chapter(figure("diagram"), figure("diagram", "  "), figure("gone", "Figure 5"), noPath, paragraph("text")), sizeOf)).toEqual([]);
  });
});

describe("readPngSize", () => {
  const dir = mkdtempSync(join(tmpdir(), "png-"));
  it("reads the size from the header, and is null for a missing file or one that is not a PNG", () => {
    writeFileSync(join(dir, "a.png"), makePng(320, 180));
    writeFileSync(join(dir, "b.png"), "this is plain text, not an image at all");
    expect(readPngSize(join(dir, "a.png"))).toEqual({ width: 320, height: 180 });
    expect(readPngSize(join(dir, "b.png"))).toBeNull();
    expect(readPngSize(join(dir, "c.png"))).toBeNull();
  });
});

describe("neighbouringParagraphs", () => {
  it("returns the two nearest non-empty paragraphs on each side, in reading order", () => {
    const target = figure("diagram", "Figure 1");
    const heading: Block = { type: "heading", text: "H", page: 1, bbox };
    const blocks = [paragraph("one"), paragraph("two"), heading, paragraph("three"), target, paragraph(" "), paragraph("four"), paragraph("five"), paragraph("six")];
    expect(neighbouringParagraphs(chapter(...blocks), target)).toEqual(["two", "three", "four", "five"]);
  });
});
