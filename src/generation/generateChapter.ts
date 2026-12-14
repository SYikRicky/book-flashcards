import type Database from "better-sqlite3";
import { getChapter, setChapterStatus } from "../books";
import { insertCard, listCards, normalizeText } from "../cards";
import { BUDGET, allocateQuotas } from "./budget";
import type { CandidateCard, CardGenerator, FailedCard } from "./types";
import { splitIntoWindows } from "./windows";

export interface GenerationProgress {
  window: number;
  windows: number;
  /** Cards inserted so far in this run. */
  inserted: number;
}

export interface GenerationResult {
  inserted: number;
  rejected: FailedCard[];
  skippedDuplicates: number;
  /** Valid candidates left out because the chapter already holds the hard cap of cards. */
  skippedOverCap: number;
}

/**
 * Generates cards for one imported chapter, section-aware window by window, each window with a quota proportional to
 * its text (D43). Invalid cards get one retry, then are dropped; fronts already in the chapter are skipped (D35).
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
  const empty: GenerationResult = { inserted: 0, rejected: [], skippedDuplicates: 0, skippedOverCap: 0 };
  if (windows.length === 0) return empty;
  const pageCount = new Set(chapter.blocks.map((block) => block.page)).size;
  const existing = listCards(db, { bookId, chapter: chapterNo });
  const quotas = allocateQuotas(windows, pageCount, existing.length);
  const seenFronts = new Set(existing.map((card) => normalizeText(card.front)));
  const room = () => BUDGET.chapterCap - existing.length - result.inserted;
  const result: GenerationResult = { ...empty };

  /** Stores candidates until `limit` are kept (the window's quota); returns the ones the validator refused and how many were kept. */
  const store = async (candidates: CandidateCard[], limit: number): Promise<{ failed: FailedCard[]; added: number }> => {
    const failed: FailedCard[] = [];
    let added = 0;
    for (const card of candidates) {
      if (added >= limit) break;
      const front = normalizeText(card.front);
      if (seenFronts.has(front)) {
        result.skippedDuplicates++;
        continue;
      }
      if (room() <= 0) {
        result.skippedOverCap++;
        continue;
      }
      const outcome = await insertCard(db, { ...card, book_id: bookId, chapter: chapterNo });
      if (outcome.ok) {
        seenFronts.add(front);
        result.inserted++;
        added++;
      } else {
        failed.push({ card, reasons: outcome.reasons });
      }
    }
    return { failed, added };
  };

  for (const [index, window] of windows.entries()) {
    const quota = quotas[index] ?? { min: 0, max: 0 };
    if (quota.max > 0 && room() > 0) {
      const request = { chapterTitle: chapter.title, blocks: window.blocks, language: "zh-HK" as const, cardsPerWindow: quota, outline: window.outline };
      const first = await store(await generator.generate(request), quota.max);
      const failed = first.failed;
      if (failed.length > 0) {
        const retried = (await generator.generate({ ...request, fixes: failed })).slice(0, failed.length);
        const { failed: stillFailed } = await store(retried, quota.max - first.added);
        const unanswered = failed.slice(retried.length);
        result.rejected.push(...stillFailed, ...unanswered);
      }
    }
    options.onProgress?.({ window: index + 1, windows: windows.length, inserted: result.inserted });
  }

  setChapterStatus(db, bookId, chapterNo, "generated");
  return result;
}
