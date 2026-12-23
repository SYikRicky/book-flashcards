import { closeSync, openSync, readSync } from "node:fs";
import type { Block, Chapter } from "../../cards";

export interface ImageSize {
  width: number;
  height: number;
}

/** A figure block with everything a card about it needs. */
export type EligibleFigure = Block & { figure_path: string; caption: string };

/** Smaller images are margin icons, not diagrams (D50). */
export const MIN_FIGURE_PX = 150;

const NEIGHBOURS_PER_SIDE = 2;
const PNG_SIGNATURE = "89504e470d0a1a0a";
const PNG_HEADER_BYTES = 24;

/** Figures worth showing to the generator: captioned, with a PNG of at least 150 px on both sides. `sizeOf` returns null for a missing image. */
export function listEligibleFigures(chapter: Chapter, sizeOf: (figurePath: string) => ImageSize | null): EligibleFigure[] {
  return chapter.blocks.filter((block): block is EligibleFigure => {
    if (block.type !== "figure" || !block.caption?.trim() || !block.figure_path) return false;
    const size = sizeOf(block.figure_path);
    return size !== null && Math.min(size.width, size.height) >= MIN_FIGURE_PX;
  });
}

/** The nearest two non-empty paragraphs on each side of a figure, in reading order. */
export function neighbouringParagraphs(chapter: Chapter, figure: Block): string[] {
  const at = chapter.blocks.indexOf(figure);
  const texts = (blocks: Block[]) => blocks.filter((block) => block.type === "paragraph" && block.text.trim()).map((block) => block.text);
  return [...texts(chapter.blocks.slice(0, at)).slice(-NEIGHBOURS_PER_SIDE), ...texts(chapter.blocks.slice(at + 1)).slice(0, NEIGHBOURS_PER_SIDE)];
}

/** Reads a PNG's size from its header; null when the file is missing or is not a PNG. */
export function readPngSize(path: string): ImageSize | null {
  const header = Buffer.alloc(PNG_HEADER_BYTES);
  try {
    const file = openSync(path, "r");
    try {
      readSync(file, header);
    } finally {
      closeSync(file);
    }
  } catch {
    return null;
  }
  return header.toString("hex", 0, 8) === PNG_SIGNATURE ? { width: header.readUInt32BE(16), height: header.readUInt32BE(20) } : null;
}
