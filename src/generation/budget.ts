/** Every number that shapes windows and card quotas, in one place (documented in docs/generation.md). */
export const BUDGET = {
  /** A window may end at a heading once it holds this much text (about half a page). */
  minWindowChars: 1000,
  /** A window never spans more than this many distinct pages. */
  maxWindowPages: 5,
  /** A trailing window smaller than this is merged into the previous one. */
  sliverChars: 800,
  /** About one card per this much text. */
  charsPerCard: 1200,
  quotaMin: 2,
  quotaMax: 6,
  /** A heading counts as a section once this much text sits under it. */
  sectionChars: 500,
  /** A window is worth at least this many cards per section, so a short section still gets a card. */
  cardsPerSection: 1,
  /** The chapter's total quota is held to about this many cards per page (0.7 left short, heading-dense sections went uncarded on a real chapter). */
  cardsPerPage: 0.85,
  /** Hard cap on cards in one chapter. */
  chapterCap: 40,
} as const;

export interface Quota {
  min: number;
  max: number;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/**
 * Card quota per window: proportional to its text (about one card per `charsPerCard`, or `cardsPerSection` per section if that is more; 2 to 6), then scaled so the
 * chapter stays near `cardsPerPage` and under the hard cap. If there are more windows than the cap allows, only the
 * largest windows get a quota of 1 and the rest 0 (skipped).
 */
export function allocateQuotas(windows: { chars: number; sections: number }[], pageCount: number, existingCards = 0): Quota[] {
  const n = windows.length;
  if (n === 0) return [];
  const target = Math.min(BUDGET.chapterCap - existingCards, Math.ceil(pageCount * BUDGET.cardsPerPage));

  if (target < n) {
    const keep = new Set(
      windows
        .map((window, index) => ({ index, chars: window.chars }))
        .sort((a, b) => b.chars - a.chars || a.index - b.index)
        .slice(0, Math.max(0, target))
        .map((entry) => entry.index),
    );
    return windows.map((_, index) => (keep.has(index) ? { min: 1, max: 1 } : { min: 0, max: 0 }));
  }

  const raw = windows.map((window) =>
    clamp(Math.max(window.chars / BUDGET.charsPerCard, window.sections * BUDGET.cardsPerSection), BUDGET.quotaMin, BUDGET.quotaMax),
  );
  const total = raw.reduce((sum, value) => sum + value, 0);
  let max: number[];
  if (total <= target) {
    max = raw.map(Math.round);
  } else {
    const scaled = raw.map((value) => (value * target) / total);
    max = scaled.map((value) => clamp(Math.floor(value), 1, BUDGET.quotaMax));
    // hand out what flooring left over, to the windows that lost the most
    const order = scaled.map((value, index) => ({ index, lost: value - Math.floor(value) })).sort((a, b) => b.lost - a.lost || a.index - b.index);
    let spare = target - max.reduce((sum, value) => sum + value, 0);
    for (const { index } of order) {
      if (spare <= 0) break;
      if ((max[index] ?? 0) < BUDGET.quotaMax) {
        max[index] = (max[index] ?? 0) + 1;
        spare--;
      }
    }
  }
  // a window never gets fewer cards than it has substantive sections, so no section is squeezed out by scaling
  const floored = max.map((value, index) => Math.max(value, Math.min(windows[index]?.sections ?? 0, BUDGET.quotaMax)));
  return floored.map((value) => ({ min: Math.max(1, value - 1), max: value }));
}
