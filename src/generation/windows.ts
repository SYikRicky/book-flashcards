import type { Block, Chapter } from "../cards";

/** Groups blocks into windows of `pagesPerWindow` distinct pages, in page order; a block is never split. */
export function splitIntoWindows(chapter: Chapter, pagesPerWindow = 6): Block[][] {
  const pages = [...new Set(chapter.blocks.map((block) => block.page))].sort((a, b) => a - b);
  const windows = new Map<number, Block[]>();
  for (const block of chapter.blocks) {
    const index = Math.floor(pages.indexOf(block.page) / pagesPerWindow);
    windows.set(index, [...(windows.get(index) ?? []), block]);
  }
  return [...windows.entries()].sort(([a], [b]) => a - b).map(([, blocks]) => blocks);
}
