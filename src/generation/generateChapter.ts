import type Database from "better-sqlite3";
import { getBookCardLanguage, getChapter, setChapterStatus } from "../books";
import { allocateQuotas } from "./budget";
import { fillGaps } from "./gaps";
import type { CardGenerator } from "./types";
import { type WriteResult, createWindowWriter } from "./windowWriter";
import { splitIntoWindows } from "./windows";

export interface GenerationProgress {
  window: number;
  windows: number;
  /** Cards inserted so far in this run. */
  inserted: number;
}

export interface GenerationResult extends WriteResult {
  /** Cards added by the final gap-fill pass (not counted in `inserted`). */
  gapFilled: number;
  /** Headings of the sections the gap-fill pass gave a card. */
  gapSections: string[];
}

/**
 * Generates cards for one imported chapter, section-aware window by window, each window with a quota proportional to
 * its text (D43). Invalid cards get one retry, then are dropped; fronts already in the chapter are skipped (D35).
 * The last step fills any substantive section that still has no card.
 */
export async function generateChapter(
  db: Database.Database,
  generator: CardGenerator,
  bookId: string,
  chapterNo: number,
  options: { onProgress?: (progress: GenerationProgress) => void } = {},
): Promise<GenerationResult> {
  const chapter = await getChapter(db, bookId, chapterNo);
  if (!chapter) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);

  const windows = splitIntoWindows(chapter);
  const writer = createWindowWriter(db, generator, { bookId, chapterNo, chapterTitle: chapter.title, language: getBookCardLanguage(db, bookId) });
  const pageCount = new Set(chapter.blocks.map((block) => block.page)).size;
  const quotas = allocateQuotas(windows, pageCount);

  for (const [index, window] of windows.entries()) {
    await writer.run(window, quotas[index] ?? { min: 0, max: 0 });
    options.onProgress?.({ window: index + 1, windows: windows.length, inserted: writer.result.inserted });
  }

  const gaps = await fillGaps(db, generator, bookId, chapterNo);
  setChapterStatus(db, bookId, chapterNo, "generated");
  return {
    ...writer.result,
    rejected: [...writer.result.rejected, ...gaps.rejected],
    skippedDuplicates: writer.result.skippedDuplicates + gaps.skippedDuplicates,
    skippedOverCap: writer.result.skippedOverCap + gaps.skippedOverCap,
    gapFilled: gaps.inserted,
    gapSections: gaps.filled,
  };
}
