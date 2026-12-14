import type Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { getTodayQueue, getTodayCounters, ReviewRefusedError, submitReview } from "../../../src/review";
import { Rating } from "../../../src/scheduling";
import { openTestDb, seedCards } from "../../helpers/seed";

// 2026-12-14 10:00 HKT (study day 2026-12-14; rollover 04:00).
const NOW = new Date("2026-12-14T02:00:00Z");
const at = (iso: string) => new Date(iso);
const nextDay = new Date(NOW.getTime() + 86_400_000);

let db: Database.Database;
beforeEach(() => {
  db = openTestDb();
});

const ids = (queue: { cardId: string }[]) => queue.map((item) => item.cardId);

describe("getTodayQueue: new cards", () => {
  it("offers at most 10 new cards a day, in chapter order", () => {
    seedCards(db, { chapters: 2, perChapter: 6 });
    const queue = getTodayQueue(db, NOW);
    expect(queue).toHaveLength(10);
    expect(queue.every((item) => item.kind === "new")).toBe(true);
    expect(ids(queue).slice(0, 6).every((id) => id.includes("-c1-"))).toBe(true);
    expect(ids(queue).slice(6).every((id) => id.includes("-c2-"))).toBe(true);
  });

  it("counts new cards already done today against the limit", () => {
    const cards = seedCards(db, { perChapter: 12 });
    for (const id of cards.slice(0, 4)) submitReview(db, id, Rating.Good, NOW);
    expect(getTodayQueue(db, NOW).filter((i) => i.kind === "new")).toHaveLength(6);
    expect(getTodayCounters(db, NOW)).toEqual({ newDone: 4, newLimit: 10, reviewsDone: 0, reviewsLimit: 60 });
  });

  it("offers the remaining new cards the next study day", () => {
    const cards = seedCards(db, { perChapter: 12 });
    for (const id of cards.slice(0, 10)) submitReview(db, id, Rating.Easy, NOW);
    expect(getTodayQueue(db, NOW).filter((i) => i.kind === "new")).toHaveLength(0);
    const tomorrow = getTodayQueue(db, nextDay).filter((i) => i.kind === "new");
    expect(ids(tomorrow)).toEqual(cards.slice(10));
  });

  it("starts a new study day at 04:00 HKT, not at midnight", () => {
    const cards = seedCards(db, { perChapter: 12 });
    const lateNight = at("2026-12-13T19:59:00Z"); // 03:59 HKT on the 14th: still the 13th
    for (const id of cards.slice(0, 10)) submitReview(db, id, Rating.Easy, lateNight);
    expect(getTodayQueue(db, at("2026-12-13T19:59:30Z")).filter((i) => i.kind === "new")).toHaveLength(0);
    expect(getTodayQueue(db, at("2026-12-13T20:01:00Z")).filter((i) => i.kind === "new")).toHaveLength(2);
  });
});

describe("getTodayQueue: due reviews and overflow", () => {
  function makeDue(count: number) {
    const cards = seedCards(db, { perChapter: count });
    // Review them in the past so they are due now (settings raised so the setup is not capped).
    db.prepare("update settings set value = '1000' where key = 'new_per_day'").run();
    const past = at("2026-11-01T02:00:00Z");
    for (const id of cards) submitReview(db, id, Rating.Easy, past);
    db.prepare("delete from review_log").run();
    db.prepare("update review_state set due = ?").run(at("2026-12-01T00:00:00Z").toISOString());
    db.prepare("update settings set value = '10' where key = 'new_per_day'").run();
    return cards;
  }

  it("caps due reviews at 60 a day and rolls the overflow to tomorrow", () => {
    const cards = makeDue(70);
    const today = getTodayQueue(db, NOW);
    expect(today.filter((i) => i.kind === "review")).toHaveLength(60);
    for (const item of today) submitReview(db, item.cardId, Rating.Hard, NOW);
    const remaining = getTodayQueue(db, NOW).filter((i) => i.kind === "review");
    expect(remaining).toHaveLength(0);
    const tomorrow = getTodayQueue(db, nextDay).filter((i) => i.kind === "review");
    expect(ids(tomorrow).sort()).toEqual(expect.arrayContaining(cards.filter((c) => !ids(today).includes(c)).slice(0, 10)));
    expect(tomorrow.length).toBeGreaterThanOrEqual(10);
  });

  it("orders due reviews oldest-due first", () => {
    const cards = makeDue(3);
    const setDue = (card: string | undefined, iso: string) =>
      db.prepare("update review_state set due = ? where card_id = ?").run(at(iso).toISOString(), card);
    setDue(cards[0], "2026-12-10T00:00:00Z");
    setDue(cards[1], "2026-12-05T00:00:00Z");
    setDue(cards[2], "2026-12-07T00:00:00Z");
    expect(ids(getTodayQueue(db, NOW))).toEqual([cards[1], cards[2], cards[0]]);
  });

  it("does not offer cards that are not due yet", () => {
    const cards = seedCards(db, { perChapter: 1 });
    submitReview(db, cards[0] as string, Rating.Easy, NOW);
    expect(getTodayQueue(db, NOW)).toEqual([]);
  });

  it("interleaves one new card after every three reviews", () => {
    makeDue(4);
    const extra = seedCards(db, { bookId: "other", perChapter: 2 });
    const kinds = getTodayQueue(db, NOW).map((i) => i.kind);
    expect(kinds).toEqual(["review", "review", "review", "new", "review", "new"]);
    expect(extra).toHaveLength(2);
  });
});

describe("getTodayCounters", () => {
  it("counts a new card regraded while learning as one new card and no reviews", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    submitReview(db, card, Rating.Again, NOW); // new -> learning, due in 1 minute
    const later = new Date(NOW.getTime() + 2 * 60_000);
    submitReview(db, card, Rating.Again, later);
    submitReview(db, card, Rating.Again, new Date(later.getTime() + 2 * 60_000));
    expect(getTodayCounters(db, later)).toMatchObject({ newDone: 1, reviewsDone: 0 });
  });

  it("falls back to default limits and Hong Kong time when settings are missing or invalid", () => {
    db.prepare("delete from settings where key in ('new_per_day', 'reviews_per_day')").run();
    db.prepare("update settings set value = 'Mars/Olympus' where key = 'timezone'").run();
    expect(getTodayCounters(db, NOW)).toEqual({ newDone: 0, newLimit: 10, reviewsDone: 0, reviewsLimit: 60 });
  });
});

describe("submitReview", () => {
  it("writes the new state and a log row together", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    submitReview(db, card, Rating.Good, NOW);
    expect(db.prepare("select state, reps from review_state where card_id = ?").get(card)).toEqual({ state: 1, reps: 1 });
    expect(db.prepare("select rating, state_before from review_log where card_id = ?").get(card)).toEqual({ rating: 3, state_before: 0 });
  });

  it("is a no-op when the same clientReviewId is submitted again", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    const first = submitReview(db, card, Rating.Good, NOW, "client-1");
    const replay = submitReview(db, card, Rating.Easy, NOW, "client-1");
    expect(replay).toEqual(first);
    expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(1);
    expect(db.prepare("select reps from review_state where card_id = ?").pluck().get(card)).toBe(1);
  });

  it("treats the same clientReviewId on another card as a different review", () => {
    const [a, b] = seedCards(db, { perChapter: 2 }) as [string, string];
    submitReview(db, a, Rating.Good, NOW, "client-1");
    submitReview(db, b, Rating.Good, NOW, "client-1");
    expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(2);
  });

  it("lets a learning card be graded again before its step is due (it comes back this pass)", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    submitReview(db, card, Rating.Again, NOW, "c1");
    expect(() => submitReview(db, card, Rating.Good, new Date(NOW.getTime() + 30_000), "c2")).not.toThrow();
    expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(2);
  });

  it("rejects grading a review-state card before it is due, writing nothing", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    submitReview(db, card, Rating.Easy, NOW);
    expect(() => submitReview(db, card, Rating.Good, NOW)).toThrow(/not due/i);
    expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(1);
  });

  it("refuses with ReviewRefusedError (not a transient error) for an unknown or not-due card", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    expect(() => submitReview(db, "nope", Rating.Good, NOW)).toThrow(ReviewRefusedError);
    submitReview(db, card, Rating.Easy, NOW);
    expect(() => submitReview(db, card, Rating.Good, NOW)).toThrow(ReviewRefusedError);
  });

  it("rejects an unknown card", () => {
    expect(() => submitReview(db, "nope", Rating.Good, NOW)).toThrow(/unknown card/i);
  });

  it("keeps review history when the card is deleted", () => {
    const [card] = seedCards(db, { perChapter: 1 }) as [string];
    submitReview(db, card, Rating.Good, NOW);
    db.prepare("delete from cards where id = ?").run(card);
    expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(1);
    expect(db.prepare("select count(*) from review_state").pluck().get()).toBe(0);
  });
});
