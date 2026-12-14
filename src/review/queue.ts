import type Database from "better-sqlite3";
import { type CardState, gradeCard, newCardState, PHASES, type Rating } from "../scheduling";
import { getSettings } from "./settings";
import { interleave, studyDay } from "./time";

export interface QueueItem {
  cardId: string;
  kind: "review" | "new";
}

export interface TodayCounters {
  newDone: number;
  newLimit: number;
  reviewsDone: number;
  reviewsLimit: number;
}

interface StateRow {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review: string | null;
}

/** The review was refused for good (unknown card, or not due); retrying cannot help. Other errors are transient. */
export class ReviewRefusedError extends Error {}

const NEW_STATE = 0;

const rowToState = (row: StateRow): CardState => ({
  due: new Date(row.due),
  stability: row.stability,
  difficulty: row.difficulty,
  scheduledDays: row.scheduled_days,
  learningSteps: row.learning_steps,
  reps: row.reps,
  lapses: row.lapses,
  state: PHASES[row.state] ?? "new",
  lastReview: row.last_review ? new Date(row.last_review) : null,
});

function isGradable(db: Database.Database, state: CardState, now: Date): boolean {
  if (state.state === "new" || state.due.getTime() <= now.getTime()) return true;
  if (state.state === "review") return false;
  const { timezone, rolloverHour } = getSettings(db);
  return studyDay(state.due, timezone, rolloverHour) === studyDay(now, timezone, rolloverHour);
}

/** Review state of a card, or a fresh new-card state when it has never been reviewed. */
export function getCardState(db: Database.Database, cardId: string, now: Date): CardState {
  const row = db.prepare("select * from review_state where card_id = ?").get(cardId) as StateRow | undefined;
  return row ? rowToState(row) : newCardState(now);
}

/** How many new cards and reviews were done in the study day containing `now`. */
export function getTodayCounters(db: Database.Database, now: Date): TodayCounters {
  const settings = getSettings(db);
  const today = studyDay(now, settings.timezone, settings.rolloverHour);
  const since = new Date(now.getTime() - 48 * 3_600_000).toISOString();
  const rows = db.prepare("select card_id, reviewed_at, state_before from review_log where reviewed_at >= ?").all(since) as {
    card_id: string;
    reviewed_at: string;
    state_before: number;
  }[];
  const todays = rows.filter((row) => studyDay(new Date(row.reviewed_at), settings.timezone, settings.rolloverHour) === today);
  // A card regraded while (re)learning uses one daily slot, however many times it is graded.
  const newCards = new Set(todays.filter((row) => row.state_before === NEW_STATE).map((row) => row.card_id));
  const reviewedCards = new Set(todays.filter((row) => row.state_before !== NEW_STATE && !newCards.has(row.card_id)).map((row) => row.card_id));
  return {
    newDone: newCards.size,
    newLimit: settings.newPerDay,
    reviewsDone: reviewedCards.size,
    reviewsLimit: settings.reviewsPerDay,
  };
}

/** Today's cards: due reviews (oldest first, within the daily cap) with new cards interleaved (D12). New cards come only from chapters in review (D46); due cards of any chapter still come due. */
export function getTodayQueue(db: Database.Database, now: Date): QueueItem[] {
  const counters = getTodayCounters(db, now);
  const reviewRoom = Math.max(0, counters.reviewsLimit - counters.reviewsDone);
  const newRoom = Math.max(0, counters.newLimit - counters.newDone);

  const reviews = db
    .prepare(
      `select s.card_id as cardId from review_state s join cards c on c.id = s.card_id
       where s.state != ? and s.due <= ? order by s.due, s.card_id limit ?`,
    )
    .all(NEW_STATE, now.toISOString(), reviewRoom) as { cardId: string }[];
  const fresh = db
    .prepare(
      `select c.id as cardId from cards c left join review_state s on s.card_id = c.id
       where s.card_id is null
         and not exists (select 1 from chapter_review r where r.book_id = c.book_id and r.chapter = c.chapter and r.enabled = 0)
       order by c.book_id, c.chapter, c.created_at, c.rowid limit ?`,
    )
    .all(newRoom) as { cardId: string }[];

  return interleave<QueueItem>(
    reviews.map(({ cardId }) => ({ cardId, kind: "review" })),
    fresh.map(({ cardId }) => ({ cardId, kind: "new" })),
  );
}

/**
 * Grades one card: writes the new state and a log row in one transaction.
 * A review-state card that is not due is rejected; a (re)learning card may be graded again any time
 * that same study day (it comes back at the end of the pass). With a `clientReviewId`, repeating the
 * same review is a no-op, so an offline client can replay safely.
 */
export function submitReview(db: Database.Database, cardId: string, rating: Rating, now: Date, clientReviewId?: string): CardState {
  return db.transaction(() => {
    if (!db.prepare("select 1 from cards where id = ?").get(cardId)) throw new ReviewRefusedError(`Unknown card ${cardId}`);
    if (
      clientReviewId &&
      db.prepare("select 1 from review_log where card_id = ? and client_review_id = ?").get(cardId, clientReviewId)
    ) {
      return getCardState(db, cardId, now);
    }
    const before = getCardState(db, cardId, now);
    if (!isGradable(db, before, now)) throw new ReviewRefusedError(`Card ${cardId} is not due yet`);

    const after = gradeCard(before, rating, now);
    db.prepare(
      `insert into review_state (card_id, due, stability, difficulty, scheduled_days, learning_steps, reps, lapses, state, last_review)
       values (@cardId, @due, @stability, @difficulty, @scheduledDays, @learningSteps, @reps, @lapses, @state, @lastReview)
       on conflict (card_id) do update set due = @due, stability = @stability, difficulty = @difficulty,
         scheduled_days = @scheduledDays, learning_steps = @learningSteps, reps = @reps, lapses = @lapses,
         state = @state, last_review = @lastReview`,
    ).run({
      cardId,
      due: after.due.toISOString(),
      stability: after.stability,
      difficulty: after.difficulty,
      scheduledDays: after.scheduledDays,
      learningSteps: after.learningSteps,
      reps: after.reps,
      lapses: after.lapses,
      state: PHASES.indexOf(after.state),
      lastReview: after.lastReview?.toISOString() ?? null,
    });
    db.prepare(
      "insert into review_log (card_id, rating, reviewed_at, state_before, due_before, client_review_id) values (?, ?, ?, ?, ?, ?)",
    ).run(cardId, rating, now.toISOString(), PHASES.indexOf(before.state), before.due.toISOString(), clientReviewId ?? null);
    return after;
  })();
}
