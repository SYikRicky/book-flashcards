import { readFile } from "node:fs/promises";
import type { Block, BlockType, Chapter } from "./types";

export class ChapterFormatError extends Error {
  constructor(path: string, detail: string) {
    super(`Malformed chapter file ${path}: ${detail}`);
    this.name = "ChapterFormatError";
  }
}

const BLOCK_TYPES: readonly string[] = ["paragraph", "heading", "figure", "table"] satisfies BlockType[];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isBlock = (value: unknown): value is Block =>
  isRecord(value) &&
  typeof value.type === "string" &&
  BLOCK_TYPES.includes(value.type) &&
  typeof value.text === "string" &&
  Number.isInteger(value.page) &&
  (value.page as number) >= 1 &&
  Array.isArray(value.bbox) &&
  value.bbox.length === 4 &&
  value.bbox.every((n) => typeof n === "number") &&
  (value.figure_path === undefined || typeof value.figure_path === "string") &&
  (value.caption === undefined || typeof value.caption === "string") &&
  (value.ocr_text === undefined || typeof value.ocr_text === "string");

/** Reads a `chapter-<n>.json` written by the extractor; the only function here that touches the filesystem. */
export async function loadChapter(path: string): Promise<Chapter> {
  let data: unknown;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new ChapterFormatError(path, error instanceof Error ? error.message : String(error));
  }
  if (
    !isRecord(data) ||
    typeof data.number !== "number" ||
    typeof data.title !== "string" ||
    !Array.isArray(data.blocks) ||
    !data.blocks.every(isBlock)
  ) {
    throw new ChapterFormatError(path, "expected {number, title, blocks[]} with valid blocks");
  }
  return data as unknown as Chapter;
}
