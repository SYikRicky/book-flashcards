import type { Block, Chapter } from "../cards";

/** Groups blocks into windows of `pagesPerWindow` distinct pages, in page order; a block is never split. */
export function splitIntoWindows(chapter: Chapter, pagesPerWindow = 6): Block[][] {
  const pages = [...new Set(chapter.blocks.map((block) => block.page))].sort((a, b) => a - b);
  const windowOfPage = new Map(pages.map((page, i) => [page, Math.floor(i / pagesPerWindow)]));
  const windows: Block[][] = [];
  for (const block of chapter.blocks) {
    (windows[windowOfPage.get(block.page) as number] ??= []).push(block);
  }
  return windows;
}
