import type Database from "better-sqlite3";
import { setChapterStatus } from "../books";
import { clearProcessedFigures } from "./figures/processed";
import { type GenerationResult, generateChapter } from "./generateChapter";
import type { CardGenerator, FigureCardGenerator } from "./types";

export type RegenerateOutcome =
  | { status: "dry-run"; wouldDelete: number }
  | { status: "refused"; reviewedCards: number }
  | { status: "regenerated"; deleted: number; backupFile: string; result: GenerationResult };

/**
 * Replaces a chapter's cards with freshly generated ones (D47). Dry run unless `confirm`; refuses, deleting nothing,
 * when any of the chapter's cards has review history; takes a backup before it deletes. The chapter's review switch is untouched.
 */
export async function regenerateChapter(
  db: Database.Database,
  generator: CardGenerator,
  bookId: string,
  chapterNo: number,
  options: { confirm: boolean; backup: () => Promise<string>; figureGenerator?: FigureCardGenerator; onProgress?: (progress: { window: number; windows: number }) => void },
): Promise<RegenerateOutcome> {
  const ids = db.prepare("select id from cards where book_id = ? and chapter = ?").pluck().all(bookId, chapterNo) as string[];
  const reviewedCards = ids.filter(
    (id) => db.prepare("select 1 from review_state where card_id = ?").get(id) || db.prepare("select 1 from review_log where card_id = ?").get(id),
  ).length;
  if (reviewedCards > 0) return { status: "refused", reviewedCards };
  if (!options.confirm) return { status: "dry-run", wouldDelete: ids.length };

  const backupFile = await options.backup();
  db.transaction(() => {
    for (const id of ids) db.prepare("delete from cards where id = ?").run(id);
    clearProcessedFigures(db, bookId, chapterNo);
    setChapterStatus(db, bookId, chapterNo, "not_read");
  })();
  const result = await generateChapter(db, generator, bookId, chapterNo, { onProgress: options.onProgress, figureGenerator: options.figureGenerator });
  return { status: "regenerated", deleted: ids.length, backupFile, result };
}
