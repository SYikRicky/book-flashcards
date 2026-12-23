import { join } from "node:path";
import type Database from "better-sqlite3";
import { getBookCardLanguage, getBookDir, getChapter, resolveWithin } from "../../books";
import { type CardError, insertCard, listCards, normalizeText, validateCard } from "../../cards";
import type { FigureCardGenerator } from "../types";
import { listEligibleFigures, neighbouringParagraphs, readPngSize } from "./eligible";
import { listProcessedFigures, markFigureProcessed } from "./processed";

export interface FigureRunResult {
  eligible: number;
  /** Generator calls made; figures processed in an earlier run need none. */
  calls: number;
  inserted: number;
  /** Figures the generator found nothing to ask about. */
  empty: number;
  skippedDuplicates: number;
  rejected: { figurePath: string; front: string; reasons: CardError[] }[];
  failed: { figurePath: string; error: string }[];
}

/**
 * Adds cards about a chapter's diagrams (D50), one generator call per figure not looked at before. Only ever adds: existing
 * cards and reviews are not touched. A figure that fails, or gives an invalid card, is reported and left for the next run.
 */
export async function generateFigureCards(
  db: Database.Database,
  generator: FigureCardGenerator,
  bookId: string,
  chapterNo: number,
  onFigure: (done: number, total: number) => void = () => {},
): Promise<FigureRunResult> {
  const chapter = await getChapter(db, bookId, chapterNo);
  const bookDir = getBookDir(db, bookId);
  if (!chapter || !bookDir) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);

  const figures = listEligibleFigures(chapter, (figurePath) => {
    const path = resolveWithin(bookDir, figurePath);
    return path ? readPngSize(path) : null;
  });
  const processed = listProcessedFigures(db, bookId, chapterNo);
  const pending = figures.filter((figure) => !processed.has(figure.figure_path));

  const language = getBookCardLanguage(db, bookId);
  const fronts = listCards(db, { bookId, chapter: chapterNo }).map((card) => card.front);
  const seenFronts = new Set(fronts.map((front) => normalizeText(front)));
  const result: FigureRunResult = { eligible: figures.length, calls: 0, inserted: 0, empty: 0, skippedDuplicates: 0, rejected: [], failed: [] };

  for (const [index, figure] of pending.entries()) {
    const figurePath = figure.figure_path;
    try {
      result.calls++;
      const cards = await generator.generate({
        chapterTitle: chapter.title,
        language,
        imagePath: join(bookDir, figurePath),
        caption: figure.caption,
        ocrText: figure.ocr_text ?? "",
        paragraphs: neighbouringParagraphs(chapter, figure),
        existingFronts: [...fronts],
      });
      if (cards.length === 0) result.empty++;
      const newCards = cards.map((card) => ({ ...card, book_id: bookId, chapter: chapterNo, source_page: figure.page, quote: figure.caption, figure_path: figurePath }));
      const rejected = newCards.flatMap((card) => {
        const check = validateCard(card, chapter);
        return check.ok ? [] : [{ figurePath, front: card.front, reasons: check.reasons }];
      });
      if (rejected.length > 0) {
        result.rejected.push(...rejected); // store none of them: the next run asks again and would add to the ones kept
      } else {
        for (const card of newCards) {
          const front = normalizeText(card.front);
          if (seenFronts.has(front)) {
            result.skippedDuplicates++;
            continue;
          }
          await insertCard(db, card);
          result.inserted++;
          fronts.push(card.front);
          seenFronts.add(front);
        }
        markFigureProcessed(db, bookId, chapterNo, figurePath);
      }
    } catch (error) {
      result.failed.push({ figurePath, error: error instanceof Error ? error.message : String(error) });
    }
    onFigure(index + 1, pending.length);
  }
  return result;
}

/** One line for the CLIs. */
export function describeFigureRun(run: FigureRunResult): string {
  const failures = run.failed.map(({ figurePath, error }) => `\n  failed ${figurePath}: ${error}`).join("");
  const rejections = run.rejected.map(({ figurePath, reasons }) => `\n  rejected a card of ${figurePath}: ${reasons.map((r) => r.code).join(", ")}`).join("");
  return `figures: eligible ${run.eligible}, calls ${run.calls}, cards added ${run.inserted}, with 0 cards ${run.empty}, duplicates skipped ${run.skippedDuplicates}, rejected ${run.rejected.length}, failed ${run.failed.length}${failures}${rejections}`;
}
