import { type Card, createEmptyCard, fsrs, type Grade, generatorParameters, Rating as FsrsRating, State } from "ts-fsrs";

/** Grades as stored in `review_log.rating`. */
export const Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 } as const;
export type Rating = (typeof Rating)[keyof typeof Rating];

export type CardPhase = "new" | "learning" | "review" | "relearning";

export interface CardState {
  due: Date;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: CardPhase;
  lastReview: Date | null;
}

/** Phases in the order stored as integers in `review_state.state`. */
export const PHASES: readonly CardPhase[] = ["new", "learning", "review", "relearning"];
const STATE_CODES: Record<CardPhase, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
};

// Default FSRS weights, 90% retention, no fuzz so the same input always gives the same schedule.
const scheduler = fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9 }));

const toFsrs = (card: CardState): Card => ({
  due: card.due,
  stability: card.stability,
  difficulty: card.difficulty,
  scheduled_days: card.scheduledDays,
  learning_steps: card.learningSteps,
  reps: card.reps,
  lapses: card.lapses,
  state: STATE_CODES[card.state],
  ...(card.lastReview ? { last_review: card.lastReview } : {}),
});

const fromFsrs = (card: Card): CardState => ({
  due: card.due,
  stability: card.stability,
  difficulty: card.difficulty,
  scheduledDays: card.scheduled_days,
  learningSteps: card.learning_steps,
  reps: card.reps,
  lapses: card.lapses,
  state: PHASES[card.state] ?? "new",
  lastReview: card.last_review ?? null,
});

export function newCardState(now: Date): CardState {
  return fromFsrs(createEmptyCard(now));
}

/** Pure: the state after answering `rating` at `now`. */
export function gradeCard(state: CardState, rating: Rating, now: Date): CardState {
  return fromFsrs(scheduler.next(toFsrs(state), now, rating as Grade).card);
}

/** Pure: when the card would next be due under each of the four grades. */
export function previewIntervals(state: CardState, now: Date): Record<Rating, Date> {
  const preview = scheduler.repeat(toFsrs(state), now);
  return {
    [Rating.Again]: preview[FsrsRating.Again].card.due,
    [Rating.Hard]: preview[FsrsRating.Hard].card.due,
    [Rating.Good]: preview[FsrsRating.Good].card.due,
    [Rating.Easy]: preview[FsrsRating.Easy].card.due,
  };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const compact = (value: number) => String(Number(value.toFixed(1)));

/** Short label for the gap between two instants: `<1m`, `10m`, `3h`, `9d`, `1.5mo`, `1.1y`. */
export function formatInterval(from: Date, to: Date): string {
  const ms = to.getTime() - from.getTime();
  if (ms < MINUTE) return "<1m";
  if (ms < HOUR) return `${Math.round(ms / MINUTE)}m`;
  if (ms < DAY) return `${Math.round(ms / HOUR)}h`;
  if (ms < 30 * DAY) return `${Math.round(ms / DAY)}d`;
  if (ms < 365 * DAY) return `${compact(ms / (30 * DAY))}mo`;
  return `${compact(ms / (365 * DAY))}y`;
}

/** A `CardState` with dates as ISO strings, safe to send to the browser or store as JSON. */
export type CardStateJson = Omit<CardState, "due" | "lastReview"> & { due: string; lastReview: string | null };

export const stateToJson = (state: CardState): CardStateJson => ({
  ...state,
  due: state.due.toISOString(),
  lastReview: state.lastReview?.toISOString() ?? null,
});

export const stateFromJson = (json: CardStateJson): CardState => ({
  ...json,
  due: new Date(json.due),
  lastReview: json.lastReview ? new Date(json.lastReview) : null,
});
