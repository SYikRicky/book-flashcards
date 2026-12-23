import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ChapterFormatError, loadChapter } from "../../../src/cards";

const write = (content: string) => {
  const path = join(mkdtempSync(join(tmpdir(), "chapter-")), "chapter-1.json");
  writeFileSync(path, content);
  return path;
};

describe("loadChapter", () => {
  it("parses a well-formed chapter", async () => {
    const json = { number: 1, title: "T", blocks: [{ type: "paragraph", text: "x", page: 1, bbox: [0, 0, 1, 1] }] };
    expect(await loadChapter(write(JSON.stringify(json)))).toEqual(json);
  });
  it("accepts a figure's optional ocr_text, and rejects one that is not a string", async () => {
    const figure = { type: "figure", text: "", page: 1, bbox: [0, 0, 1, 1], ocr_text: "Task A" };
    const json = { number: 1, title: "T", blocks: [figure] };
    expect(await loadChapter(write(JSON.stringify(json)))).toEqual(json);
    await expect(loadChapter(write(JSON.stringify({ ...json, blocks: [{ ...figure, ocr_text: 3 }] })))).rejects.toBeInstanceOf(ChapterFormatError);
  });
  it("throws ChapterFormatError on malformed JSON", async () => {
    await expect(loadChapter(write("{not json"))).rejects.toBeInstanceOf(ChapterFormatError);
  });
  it("throws ChapterFormatError on a wrong shape", async () => {
    await expect(loadChapter(write(JSON.stringify({ number: 1, blocks: [{ page: 0 }] })))).rejects.toBeInstanceOf(
      ChapterFormatError,
    );
  });
});
