import type Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { getBookProgress, getStreakDays, submitReview } from "../../../src/review";
import { Rating } from "../../../src/scheduling";
import { openTestDb, seedCards } from "../../helpers/seed";

const day = (d: number, hourUtc = 2) => new Date(Date.UTC(2026, 11, d, hourUtc)); // Dec d, 10:00 HKT
let db: Database.Database;
beforeEach(() => {
  db = openTestDb();
});

describe("getBookProgress", () => {
  it("counts total, seen and mature cards per book", () => {
    const cards = seedCards(db, { perChapter: 4 });
    submitReview(db, cards[0] as string, Rating.Good, day(14));
    submitReview(db, cards[1] as string, Rating.Good, day(14));
    db.prepare("update review_state set stability = 30 where card_id = ?").run(cards[1]);
    expect(getBookProgress(db)).toEqual([{ bookId: "book", cardsTotal: 4, cardsSeen: 2, cardsMature: 1 }]);
  });

  it("treats stability of exactly 21 days as mature and 20.9 as not", () => {
    const cards = seedCards(db, { perChapter: 2 });
    for (const id of cards) submitReview(db, id, Rating.Good, day(14));
    db.prepare("update review_state set stability = 21 where card_id = ?").run(cards[0]);
    db.prepare("update review_state set stability = 20.9 where card_id = ?").run(cards[1]);
    expect(getBookProgress(db)[0]?.cardsMature).toBe(1);
  });

  it("reports a book with no reviews as 0 seen", () => {
    seedCards(db, { perChapter: 3 });
    expect(getBookProgress(db)).toEqual([{ bookId: "book", cardsTotal: 3, cardsSeen: 0, cardsMature: 0 }]);
  });
});

describe("getStreakDays", () => {
  function reviewOn(days: number[]) {
    const cards = seedCards(db, { perChapter: days.length });
    days.forEach((d, i) => submitReview(db, cards[i] as string, Rating.Good, day(d)));
  }

  it("counts consecutive study days ending today", () => {
    reviewOn([12, 13, 14]);
    expect(getStreakDays(db, day(14))).toBe(3);
  });
  it("keeps yesterday's streak while today is still unreviewed", () => {
    reviewOn([12, 13]);
    expect(getStreakDays(db, day(14))).toBe(2);
  });
  it("breaks on a gap day", () => {
    reviewOn([10, 11, 13, 14]);
    expect(getStreakDays(db, day(14))).toBe(2);
  });
  it("is 0 with no reviews", () => {
    expect(getStreakDays(db, day(14))).toBe(0);
  });
});
