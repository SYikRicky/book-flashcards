import type Database from "better-sqlite3";
import { getBookCardLanguage, getBookDir, getChapter, resolveWithin } from "../../books";
import { type CardError, insertCard, listCards, normalizeText } from "../../cards";
import type { FigureCardGenerator } from "../types";
import { listEligibleFigures, neighbouringParagraphs, readPngSize } from "./eligible";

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

  const imagePath = (figurePath: string) => resolveWithin(bookDir, figurePath);
  const figures = listEligibleFigures(chapter, (figurePath) => {
    const path = imagePath(figurePath);
    return path ? readPngSize(path) : null;
  });
  const processed = new Set(db.prepare("select figure_path from processed_figures where book_id = ? and chapter = ?").pluck().all(bookId, chapterNo));
  const pending = figures.filter((figure) => !processed.has(figure.figure_path));
  const markProcessed = db.prepare("insert into processed_figures (book_id, chapter, figure_path) values (?, ?, ?)");

  const language = getBookCardLanguage(db, bookId);
  const fronts = listCards(db, { bookId, chapter: chapterNo }).map((card) => card.front);
  const seenFronts = new Set(fronts.map((front) => normalizeText(front)));
  const result: FigureRunResult = { eligible: figures.length, calls: 0, inserted: 0, empty: 0, skippedDuplicates: 0, rejected: [], failed: [] };

  for (const [index, figure] of pending.entries()) {
    const figurePath = figure.figure_path;
    const rejectedBefore = result.rejected.length;
    try {
      result.calls++;
      const cards = await generator.generate({
        chapterTitle: chapter.title,
        language,
        imagePath: imagePath(figurePath) as string, // eligible figures resolved above
        caption: figure.caption,
        ocrText: figure.ocr_text ?? "",
        paragraphs: neighbouringParagraphs(chapter, figure),
        existingFronts: [...fronts],
      });
      if (cards.length === 0) result.empty++;
      for (const card of cards) {
        if (seenFronts.has(normalizeText(card.front))) {
          result.skippedDuplicates++;
          continue;
        }
        const outcome = await insertCard(db, { ...card, book_id: bookId, chapter: chapterNo, source_page: figure.page, quote: figure.caption, figure_path: figurePath });
        if (outcome.ok) {
          result.inserted++;
          fronts.push(card.front);
          seenFronts.add(normalizeText(card.front));
        } else {
          result.rejected.push({ figurePath, front: card.front, reasons: outcome.reasons });
        }
      }
      if (result.rejected.length === rejectedBefore) markProcessed.run(bookId, chapterNo, figurePath);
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
