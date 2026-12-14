import type { Block, Chapter } from "../cards";
import { BUDGET } from "./budget";

/** Consecutive blocks sent to the generator together, with the headings they contain. */
export interface GenerationWindow {
  blocks: Block[];
  /** Heading texts inside the window, in order (false headings left out). */
  outline: string[];
  /** Characters of text (figure captions included). */
  chars: number;
}

const textOf = (block: Block): string => (block.type === "figure" ? (block.caption ?? block.text) : block.text);

/** Labels like `User prompt:` or `SYSTEM` are tagged as headings by the extractor but do not open a section. */
const isFalseHeading = (text: string): boolean => /:\s*$/.test(text) || /^[A-Z][A-Z\s]{0,11}$/.test(text.trim());

const isSectionHeading = (block: Block): boolean => block.type === "heading" && !isFalseHeading(block.text);

/**
 * Groups a chapter's blocks into windows (pure, deterministic). A window ends at a section heading once it holds
 * `minWindowChars` of text, is forced to end before a sixth distinct page, and a trailing window smaller than
 * `sliverChars` merges into the previous one. Blocks are never split and page order is kept.
 */
export function splitIntoWindows(chapter: Chapter): GenerationWindow[] {
  const blocks = [...chapter.blocks].sort((a, b) => a.page - b.page);
  const windows: GenerationWindow[] = [];
  let current: GenerationWindow | undefined;
  let pages = new Set<number>();

  for (const block of blocks) {
    const startsSection = isSectionHeading(block);
    const full = current !== undefined && current.chars >= BUDGET.minWindowChars;
    const tooManyPages = current !== undefined && !pages.has(block.page) && pages.size >= BUDGET.maxWindowPages;
    if (!current || tooManyPages || (startsSection && full)) {
      current = { blocks: [], outline: [], chars: 0 };
      windows.push(current);
      pages = new Set();
    }
    current.blocks.push(block);
    current.chars += textOf(block).length;
    pages.add(block.page);
    if (startsSection) current.outline.push(block.text.trim());
  }

  const last = windows.at(-1);
  const before = windows.at(-2);
  if (last && before && last.chars < BUDGET.sliverChars) {
    before.blocks.push(...last.blocks);
    before.outline.push(...last.outline);
    before.chars += last.chars;
    windows.pop();
  }
  return windows;
}
