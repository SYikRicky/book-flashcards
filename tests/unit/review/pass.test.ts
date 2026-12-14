import { describe, expect, it } from "vitest";
import { createPass, currentCardId, gradeInPass, type PassCard, shouldRequeue } from "../../../src/review";
import { newCardState, Rating } from "../../../src/scheduling";

const HK = { timezone: "Asia/Hong_Kong", rolloverHour: 4 };
const NOW = new Date("2026-12-14T02:00:00Z"); // 10:00 HKT
const COUNTERS = { newDone: 0, newLimit: 10, reviewsDone: 0, reviewsLimit: 60 };
const fresh = (id: string): PassCard => ({ id, kind: "new", state: newCardState(NOW) });
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe("review pass", () => {
  it("walks the queue in order and counts each new card once", () => {
    let pass = createPass([fresh("a"), fresh("b")], COUNTERS);
    expect(currentCardId(pass)).toBe("a");
    pass = gradeInPass(pass, Rating.Easy, NOW, HK);
    expect(currentCardId(pass)).toBe("b");
    pass = gradeInPass(pass, Rating.Easy, NOW, HK);
    expect(currentCardId(pass)).toBeUndefined();
    expect(pass.counters).toMatchObject({ newDone: 2, reviewsDone: 0 });
  });

  it("brings a card graded Again back at the end of the current pass", () => {
    let pass = createPass([fresh("a"), fresh("b"), fresh("c")], COUNTERS);
    pass = gradeInPass(pass, Rating.Again, NOW, HK);
    expect(pass.queue.slice(pass.position)).toEqual(["b", "c", "a"]);
    pass = gradeInPass(pass, Rating.Easy, NOW, HK);
    pass = gradeInPass(pass, Rating.Easy, NOW, HK);
    expect(currentCardId(pass)).toBe("a");
  });

  it("sends a card back to the end again if it is graded Again twice, without recounting it", () => {
    let pass = createPass([fresh("a"), fresh("b")], COUNTERS);
    pass = gradeInPass(pass, Rating.Again, NOW, HK);
    pass = gradeInPass(pass, Rating.Easy, NOW, HK); // b
    pass = gradeInPass(pass, Rating.Again, at(2), HK); // a again
    expect(currentCardId(pass)).toBe("a");
    expect(pass.counters.newDone).toBe(2);
    pass = gradeInPass(pass, Rating.Easy, at(4), HK);
    expect(currentCardId(pass)).toBeUndefined();
    expect(pass.counters.newDone).toBe(2);
  });

  it("does not bring a card back once it has graduated to review", () => {
    let pass = createPass([fresh("a")], COUNTERS);
    pass = gradeInPass(pass, Rating.Easy, NOW, HK);
    expect(currentCardId(pass)).toBeUndefined();
    expect(pass.states.a?.state).toBe("review");
  });

  it("lapsing a review card (Again) also brings it back this pass and counts as a review", () => {
    const graduated = gradeInPass(createPass([fresh("a")], COUNTERS), Rating.Easy, NOW, HK).states.a!;
    const due = graduated.due;
    let pass = createPass([{ id: "a", kind: "review", state: graduated }], COUNTERS);
    pass = gradeInPass(pass, Rating.Again, due, HK);
    expect(pass.states.a).toMatchObject({ state: "relearning", lapses: 1 });
    expect(currentCardId(pass)).toBe("a");
    expect(pass.counters).toMatchObject({ newDone: 0, reviewsDone: 1 });
  });

  it("does not mutate the pass it is given", () => {
    const pass = createPass([fresh("a"), fresh("b")], COUNTERS);
    const copy = structuredClone(pass);
    gradeInPass(pass, Rating.Again, NOW, HK);
    expect(pass).toEqual(copy);
  });

  it("replaying the same grades rebuilds the same pass (offline reload)", () => {
    const start = createPass([fresh("a"), fresh("b"), fresh("c")], COUNTERS);
    const grades = [Rating.Again, Rating.Good, Rating.Easy] as const;
    const play = () => grades.reduce((pass, rating, i) => gradeInPass(pass, rating, at(i), HK), start);
    expect(play()).toEqual(play());
    expect(currentCardId(play())).toBe("a");
  });
});

describe("counters already on the server", () => {
  it("does not count again a card the server already counted today", () => {
    const reviewedToday = { ...newCardState(NOW), state: "learning" as const, lastReview: at(-30), due: at(-1) };
    const pass = createPass([{ id: "a", kind: "review", state: reviewedToday }], { ...COUNTERS, reviewsDone: 1 }, { clock: HK, now: NOW });
    expect(gradeInPass(pass, Rating.Good, NOW, HK).counters.reviewsDone).toBe(1);
  });
  it("counts a card last reviewed on an earlier study day", () => {
    const old = { ...newCardState(NOW), state: "review" as const, lastReview: at(-3 * 1440), due: at(-1) };
    const pass = createPass([{ id: "a", kind: "review", state: old }], COUNTERS, { clock: HK, now: NOW });
    expect(gradeInPass(pass, Rating.Good, NOW, HK).counters.reviewsDone).toBe(1);
  });
});

describe("shouldRequeue", () => {
  const learning = (due: Date) => ({ ...newCardState(NOW), state: "learning" as const, due });
  it("is true for a learning step due later the same study day", () => {
    expect(shouldRequeue(learning(at(10)), NOW, HK)).toBe(true);
  });
  it("is false when the step falls after the 04:00 rollover", () => {
    const late = new Date("2026-12-13T19:55:00Z"); // 03:55 HKT
    expect(shouldRequeue(learning(new Date(late.getTime() + 10 * 60_000)), late, HK)).toBe(false);
  });
  it("is false for review and new states", () => {
    expect(shouldRequeue({ ...newCardState(NOW), state: "review", due: at(10 * 1440) }, NOW, HK)).toBe(false);
    expect(shouldRequeue(newCardState(NOW), NOW, HK)).toBe(false);
  });
});
