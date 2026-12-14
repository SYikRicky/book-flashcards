import type Database from "better-sqlite3";
import { getBookCardLanguage, getChapter } from "../books";
import { type Block, type Chapter, listCards, normalizeText } from "../cards";
import type { Quota } from "./budget";
import { type WriteResult, createWindowWriter } from "./windowWriter";
import type { CardGenerator } from "./types";
import { isSectionHeading } from "./windows";

/** A heading and the blocks under it, up to the next section heading. */
export interface Section {
  heading: string;
  blocks: Block[];
}

/** A section needs this much paragraph text to be worth a card (D46). */
export const MIN_SECTION_CHARS = 400;
export const GAP_QUOTA: Quota = { min: 1, max: 2 };

const textOf = (block: Block): string => (block.type === "figure" ? (block.caption ?? block.text) : block.text);

/** Splits a chapter into sections by position (two sections with the same title stay distinct); text before the first heading belongs to none. */
function listSections(chapter: Chapter): Section[] {
  const sections: Section[] = [];
  for (const block of chapter.blocks) {
    if (isSectionHeading(block)) sections.push({ heading: block.text.trim(), blocks: [block] });
    else sections.at(-1)?.blocks.push(block);
  }
  return sections;
}

const isSubstantive = (section: Section): boolean =>
  section.blocks.filter((block) => block.type === "paragraph").reduce((sum, block) => sum + block.text.length, 0) >= MIN_SECTION_CHARS;

/** Substantive sections in which no card's quote lies (pure, deterministic). */
export function findUncoveredSections(chapter: Chapter, cards: { source_page: number; quote: string }[]): Section[] {
  const quotes = cards.map((card) => ({ page: card.source_page, quote: normalizeText(card.quote) }));
  const isCovered = (section: Section) =>
    section.blocks.some((block) => {
      const text = normalizeText(textOf(block));
      return quotes.some((q) => q.page === block.page && q.quote !== "" && text.includes(q.quote));
    });
  return listSections(chapter).filter((section) => isSubstantive(section) && !isCovered(section));
}

/** One window for one uncovered section: its blocks, an outline of just its heading, quota 1 to 2. */
export function buildGapWindow(section: Section): { blocks: Block[]; outline: string[]; quota: Quota } {
  return { blocks: section.blocks, outline: [section.heading], quota: GAP_QUOTA };
}

export interface GapFillResult extends WriteResult {
  /** Headings of the sections that got at least one new card. */
  filled: string[];
}

/** Gives every uncovered substantive section of a generated chapter its own window; a second run finds nothing to fill. */
export async function fillGaps(db: Database.Database, generator: CardGenerator, bookId: string, chapterNo: number): Promise<GapFillResult> {
  const chapter = await getChapter(db, bookId, chapterNo);
  if (!chapter) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);
  const writer = createWindowWriter(db, generator, { bookId, chapterNo, chapterTitle: chapter.title, language: getBookCardLanguage(db, bookId) });
  const filled: string[] = [];
  for (const section of findUncoveredSections(chapter, listCards(db, { bookId, chapter: chapterNo }))) {
    const window = buildGapWindow(section);
    if ((await writer.run(window, window.quota)) > 0) filled.push(section.heading);
  }
  return { ...writer.result, filled };
}
