import type Database from "better-sqlite3";
import { getChapter, setChapterStatus } from "../books";
import { insertCard, listCards, normalizeText } from "../cards";
import type { CandidateCard, CardGenerator, FailedCard } from "./types";
import { splitIntoWindows } from "./windows";

const TARGET_CARDS = { min: 6, max: 10 };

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
}

/** Generates cards for one imported chapter window by window; invalid cards get one retry, then are dropped (D31). */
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
  if (windows.length === 0) return { inserted: 0, rejected: [], skippedDuplicates: 0 };
  const max = Math.max(1, Math.floor(TARGET_CARDS.max / windows.length));
  const cardsPerWindow = { min: Math.min(max, Math.ceil(TARGET_CARDS.min / windows.length)), max };
  const seenFronts = new Set(listCards(db, { bookId, chapter: chapterNo }).map((card) => normalizeText(card.front)));
  const result: GenerationResult = { inserted: 0, rejected: [], skippedDuplicates: 0 };

  /** Stores each candidate; returns the ones the validator refused. */
  const store = async (candidates: CandidateCard[]): Promise<FailedCard[]> => {
    const failed: FailedCard[] = [];
    for (const card of candidates) {
      const front = normalizeText(card.front);
      if (seenFronts.has(front)) {
        result.skippedDuplicates++;
        continue;
      }
      const stored = await insertCard(db, { ...card, book_id: bookId, chapter: chapterNo });
      if (stored.ok) {
        seenFronts.add(front);
        result.inserted++;
      } else {
        failed.push({ card, reasons: stored.reasons });
      }
    }
    return failed;
  };

  for (const [index, blocks] of windows.entries()) {
    const request = { chapterTitle: chapter.title, blocks, language: "zh-HK" as const, cardsPerWindow };
    const failed = await store(await generator.generate(request));
    if (failed.length > 0) {
      const retried = (await generator.generate({ ...request, fixes: failed })).slice(0, failed.length);
      const stillFailed = await store(retried);
      const unanswered = failed.slice(retried.length);
      result.rejected.push(...stillFailed, ...unanswered);
    }
    options.onProgress?.({ window: index + 1, windows: windows.length, inserted: result.inserted });
  }

  setChapterStatus(db, bookId, chapterNo, "generated");
  return result;
}
