import type Database from "better-sqlite3";
import { insertCard, listCards, normalizeText } from "../cards";
import type { Block } from "../cards";
import { BUDGET, type Quota } from "./budget";
import type { CandidateCard, CardGenerator, FailedCard } from "./types";

export interface WriteResult {
  inserted: number;
  rejected: FailedCard[];
  skippedDuplicates: number;
  /** Valid candidates left out because this run reached the cap of new cards. */
  skippedOverCap: number;
}

export interface WindowWriter {
  result: WriteResult;
  /** New cards the run may still add. */
  room(): number;
  /** Asks the generator about one window and stores what passes the validator; returns how many cards were stored. */
  run(window: { blocks: Block[]; outline: string[] }, quota: Quota): Promise<number>;
}

/**
 * Generates and stores cards window by window for one chapter: fronts already in the chapter (or stored earlier in the
 * run) are skipped (D35), a window keeps at most its quota, invalid cards get one retry and are then reported.
 */
export function createWindowWriter(
  db: Database.Database,
  generator: CardGenerator,
  target: { bookId: string; chapterNo: number; chapterTitle: string },
): WindowWriter {
  const { bookId, chapterNo, chapterTitle } = target;
  const seenFronts = new Set(listCards(db, { bookId, chapter: chapterNo }).map((card) => normalizeText(card.front)));
  const result: WriteResult = { inserted: 0, rejected: [], skippedDuplicates: 0, skippedOverCap: 0 };
  const room = () => BUDGET.chapterCap - result.inserted;

  /** Stores candidates until `limit` are kept; returns the ones the validator refused and how many were kept. */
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

  const run: WindowWriter["run"] = async (window, quota) => {
    if (quota.max <= 0 || room() <= 0) return 0;
    const request = { chapterTitle, blocks: window.blocks, language: "zh-HK" as const, cardsPerWindow: quota, outline: window.outline };
    const first = await store(await generator.generate(request), quota.max);
    let added = first.added;
    if (first.failed.length > 0) {
      const retried = (await generator.generate({ ...request, fixes: first.failed })).slice(0, first.failed.length);
      const second = await store(retried, quota.max - first.added);
      added += second.added;
      result.rejected.push(...second.failed, ...first.failed.slice(retried.length));
    }
    return added;
  };

  return { result, room, run };
}
