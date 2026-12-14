import type Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { getTodayQueue, setChapterInReview, submitReview } from "../../../src/review";
import { Rating } from "../../../src/scheduling";
import { openTestDb, seedCards } from "../../helpers/seed";

const NOW = new Date("2026-12-14T02:00:00Z");
const LATER = new Date(NOW.getTime() + 3 * 86_400_000);
let db: Database.Database;
beforeEach(() => {
  db = openTestDb();
});
const newIds = (now: Date) => getTodayQueue(db, now).filter((i) => i.kind === "new").map((i) => i.cardId);

describe("chapter review scope", () => {
  it("is on for every chapter by default", () => {
    seedCards(db, { chapters: 2, perChapter: 3 });
    expect(newIds(NOW)).toHaveLength(6);
  });

  it("keeps the new cards of a switched-off chapter out of the queue", () => {
    seedCards(db, { chapters: 2, perChapter: 3 });
    setChapterInReview(db, "book", 2, false);
    const ids = newIds(NOW);
    expect(ids).toHaveLength(3);
    expect(ids.every((id) => id.includes("-c1-"))).toBe(true);
  });

  it("brings them back when switched on again", () => {
    seedCards(db, { chapters: 2, perChapter: 3 });
    setChapterInReview(db, "book", 2, false);
    setChapterInReview(db, "book", 2, true);
    expect(newIds(NOW)).toHaveLength(6);
  });

  it("still serves the due cards of a chapter switched off after they were learned", () => {
    const [first] = seedCards(db, { chapters: 2, perChapter: 3 });
    submitReview(db, first as string, Rating.Good, NOW);
    setChapterInReview(db, "book", 1, false);
    const queue = getTodayQueue(db, LATER);
    expect(queue.filter((i) => i.kind === "review").map((i) => i.cardId)).toEqual([first]);
    expect(queue.filter((i) => i.kind === "new").every((i) => i.cardId.includes("-c2-"))).toBe(true);
  });

  it("leaves the daily new limit at 10 and fills it from enabled chapters only", () => {
    seedCards(db, { chapters: 3, perChapter: 8 });
    setChapterInReview(db, "book", 3, false);
    const ids = newIds(NOW);
    expect(ids).toHaveLength(10);
    expect(ids.some((id) => id.includes("-c3-"))).toBe(false);
  });

  it("is per book: the same chapter number of another book is unaffected", () => {
    seedCards(db, { bookId: "x", chapters: 1, perChapter: 2 });
    seedCards(db, { bookId: "y", chapters: 1, perChapter: 2 });
    setChapterInReview(db, "x", 1, false);
    expect(newIds(NOW).every((id) => id.startsWith("y-"))).toBe(true);
  });
});
