import { describe, expect, it } from "vitest";
import { type CardState, gradeCard, newCardState, previewIntervals, Rating } from "../../../src/scheduling";

const T0 = new Date("2026-12-14T00:00:00Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);
const days = (n: number) => new Date(T0.getTime() + n * 86_400_000);

/** A card that has graduated to review state: Good, then Good again after the learning step. */
function graduated(): CardState {
  const learning = gradeCard(newCardState(T0), Rating.Good, T0);
  return gradeCard(learning, Rating.Good, minutes(10));
}

describe("scheduling (ts-fsrs behind one module)", () => {
  it("a new card starts in state new with no reps, due now", () => {
    expect(newCardState(T0)).toMatchObject({ state: "new", reps: 0, lapses: 0, due: T0, lastReview: null });
  });

  it("new card + Good enters learning, due in minutes", () => {
    const next = gradeCard(newCardState(T0), Rating.Good, T0);
    expect(next).toMatchObject({ state: "learning", reps: 1, lastReview: T0 });
    expect(next.due.getTime()).toBeGreaterThan(T0.getTime());
    expect(next.due.getTime()).toBeLessThan(days(1).getTime());
  });

  it("a learning card that passes graduates to review, due at least a day out", () => {
    const card = graduated();
    expect(card.state).toBe("review");
    expect(card.scheduledDays).toBeGreaterThanOrEqual(1);
  });

  it("lapse: Again on a review card goes to relearning and counts a lapse", () => {
    const card = graduated();
    const lapsed = gradeCard(card, Rating.Again, days(card.scheduledDays + 1));
    expect(lapsed.state).toBe("relearning");
    expect(lapsed.lapses).toBe(card.lapses + 1);
  });

  it("easy pass schedules a longer interval than Good", () => {
    const card = graduated();
    const at = card.due;
    expect(gradeCard(card, Rating.Easy, at).scheduledDays).toBeGreaterThan(gradeCard(card, Rating.Good, at).scheduledDays);
  });

  it("is deterministic: same input, same output (fuzz off)", () => {
    const card = graduated();
    expect(gradeCard(card, Rating.Good, card.due)).toEqual(gradeCard(card, Rating.Good, card.due));
  });

  it("previews the next due time for all four grades, never decreasing from Again to Easy", () => {
    const preview = previewIntervals(graduated(), graduated().due);
    const due = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].map((r) => preview[r].getTime());
    expect(due).toEqual([...due].sort((a, b) => a - b));
    expect(new Set(due).size).toBeGreaterThan(1);
  });

  it("does not mutate the state it is given", () => {
    const card = newCardState(T0);
    const copy = structuredClone(card);
    gradeCard(card, Rating.Good, T0);
    expect(card).toEqual(copy);
  });
});
