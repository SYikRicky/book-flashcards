import type { Block, Chapter } from "../cards";
import { BUDGET } from "./budget";

/** Consecutive blocks sent to the generator together, with the headings they contain. */
export interface GenerationWindow {
  blocks: Block[];
  /** Heading texts inside the window, in order (false headings left out). */
  outline: string[];
  /** Characters of text (figure captions included). */
  chars: number;
  /** Headings with at least `charsUnderHeading` of text under them: the sections worth a card each. */
  sections: number;
}

const textOf = (block: Block): string => (block.type === "figure" ? (block.caption ?? block.text) : block.text);

/** Labels like `User prompt:` or `SYSTEM` are tagged as headings by the extractor but do not open a section. */
const isFalseHeading = (text: string): boolean => /:\s*$/.test(text) || /^[A-Z][A-Z\s]{0,11}$/.test(text.trim());

export const isSectionHeading = (block: Block): boolean => block.type === "heading" && !isFalseHeading(block.text);

/**
 * Groups a chapter's blocks into windows (pure, deterministic). A window ends at a section heading once it holds
 * `minWindowChars` of text or one substantive section (so short sections are never buried in a bigger neighbour), is forced to end before a sixth distinct page, and a trailing window smaller than
 * `sliverChars` merges into the previous one. Blocks are never split and page order is kept.
 */
export function splitIntoWindows(chapter: Chapter): GenerationWindow[] {
  const blocks = [...chapter.blocks].sort((a, b) => a.page - b.page);
  const windows: GenerationWindow[] = [];
  let current: GenerationWindow | undefined;
  let pages = new Set<number>();
  let charsUnderHeading = 0; // text under the section heading currently open in `current`

  for (const block of blocks) {
    const startsSection = isSectionHeading(block);
    const full = current !== undefined && (current.chars >= BUDGET.minWindowChars || current.sections >= 1);
    const tooManyPages = current !== undefined && !pages.has(block.page) && pages.size >= BUDGET.maxWindowPages;
    if (!current || tooManyPages || (startsSection && full)) {
      current = { blocks: [], outline: [], chars: 0, sections: 0 };
      charsUnderHeading = 0;
      windows.push(current);
      pages = new Set();
    }
    if (startsSection) charsUnderHeading = 0;
    const charsBefore = charsUnderHeading;
    current.blocks.push(block);
    current.chars += textOf(block).length;
    if (!startsSection) {
      charsUnderHeading += textOf(block).length;
      if (charsBefore < BUDGET.sectionChars && charsUnderHeading >= BUDGET.sectionChars && current.outline.length > 0) current.sections++; // the outline check: text before the first heading is no section
    }
    pages.add(block.page);
    if (startsSection) current.outline.push(block.text.trim());
  }

  const last = windows.at(-1);
  const previous = windows.at(-2);
  if (last && previous && last.chars < BUDGET.sliverChars) {
    previous.blocks.push(...last.blocks);
    previous.outline.push(...last.outline);
    previous.sections += last.sections;
    previous.chars += last.chars;
    windows.pop();
  }
  return windows;
}
