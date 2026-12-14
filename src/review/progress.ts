import type Database from "better-sqlite3";
import { getSettings } from "./settings";
import { streakFrom, studyDay } from "./time";

export interface BookProgress {
  bookId: string;
  cardsTotal: number;
  cardsSeen: number;
  cardsMature: number;
}

/** A card is mature once FSRS stability reaches 21 days. */
const MATURE_STABILITY_DAYS = 21;

export function getBookProgress(db: Database.Database): BookProgress[] {
  return db
    .prepare(
      `select c.book_id as bookId, count(*) as cardsTotal,
         count(s.card_id) as cardsSeen,
         coalesce(sum(s.stability >= ?), 0) as cardsMature
       from cards c left join review_state s on s.card_id = c.id and s.reps > 0
       group by c.book_id order by c.book_id`,
    )
    .all(MATURE_STABILITY_DAYS) as BookProgress[];
}

export function getStreakDays(db: Database.Database, now: Date): number {
  const settings = getSettings(db);
  const reviewDays = new Set(
    (db.prepare("select reviewed_at from review_log").pluck().all() as string[]).map((at) =>
      studyDay(new Date(at), settings.timezone, settings.rolloverHour),
    ),
  );
  return streakFrom(reviewDays, studyDay(now, settings.timezone, settings.rolloverHour));
}
