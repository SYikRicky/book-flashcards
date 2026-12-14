import { describe, expect, it } from "vitest";
import { BUDGET, allocateQuotas } from "../../../src/generation/budget";

const windows = (chars: number[], pages: number) => allocateQuotas(chars.map((c) => ({ chars: c, sections: 0 })), pages);

describe("budget constants", () => {
  it("are the documented values", () => {
    expect(BUDGET).toEqual({
      minWindowChars: 1000,
      maxWindowPages: 5,
      sliverChars: 800,
      charsPerCard: 1200,
      quotaMin: 2,
      quotaMax: 6,
      cardsPerPage: 0.85,
      sectionChars: 500,
      cardsPerSection: 1,
      chapterCap: 40,
    });
  });
});

describe("allocateQuotas", () => {
  it("gives a small window the minimum quota and a long one more", () => {
    const [small, large] = windows([1000, 6000], 40);
    expect(small?.max).toBe(2);
    expect(large?.max).toBeGreaterThan(small?.max ?? 0);
  });

  it("keeps each quota between 1 and 6 with min <= max", () => {
    for (const q of windows([10, 900, 2600, 5000, 9000, 40000], 200)) {
      expect(q.max).toBeGreaterThanOrEqual(1);
      expect(q.max).toBeLessThanOrEqual(6);
      expect(q.min).toBeGreaterThanOrEqual(1);
      expect(q.min).toBeLessThanOrEqual(q.max);
    }
  });

  it("is proportional to text: more characters never mean a smaller quota", () => {
    const quotas = windows([1500, 3000, 4500, 6000, 7500], 200).map((q) => q.max);
    expect(quotas).toEqual([...quotas].sort((a, b) => a - b));
  });

  it("holds a long chapter to about 0.85 cards per page and never above the hard cap", () => {
    const many = Array.from({ length: 12 }, () => ({ chars: 12000, sections: 0 }));
    const total = allocateQuotas(many, 42).reduce((sum, q) => sum + q.max, 0);
    expect(total).toBeLessThanOrEqual(Math.ceil(42 * 0.85));
    const huge = Array.from({ length: 80 }, () => ({ chars: 12000, sections: 0 }));
    expect(allocateQuotas(huge, 400).reduce((sum, q) => sum + q.max, 0)).toBeLessThanOrEqual(40);
  });

  it("gives a window with many sections more than a same-size window with one", () => {
    const [flat, dense] = allocateQuotas([{ chars: 3000, sections: 1 }, { chars: 3000, sections: 5 }], 100);
    expect(dense?.max).toBeGreaterThan(flat?.max ?? 0);
  });

  it("leaves room under the cap for cards the chapter already has", () => {
    const many = Array.from({ length: 12 }, () => ({ chars: 12000, sections: 0 }));
    const total = allocateQuotas(many, 100, 7).reduce((sum, q) => sum + q.max, 0);
    expect(total).toBeLessThanOrEqual(40 - 7);
  });

  it("never gives a window fewer cards than it has substantive sections, even when the chapter is tight", () => {
    const quotas = allocateQuotas(Array.from({ length: 10 }, () => ({ chars: 3000, sections: 3 })), 20);
    for (const q of quotas) expect(q.max).toBeGreaterThanOrEqual(3);
  });

  it("is deterministic and returns one quota per window", () => {
    const input = [3000, 5200, 1800, 7000];
    expect(windows(input, 20)).toEqual(windows(input, 20));
    expect(windows(input, 20)).toHaveLength(4);
    expect(windows([], 0)).toEqual([]);
  });
});
