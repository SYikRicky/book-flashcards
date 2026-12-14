import { type CardState, gradeCard, type Rating } from "../scheduling";
import type { TodayCounters } from "./queue";
import { studyDay } from "./time";

export interface PassCard {
  id: string;
  kind: "review" | "new";
  state: CardState;
}

export interface PassClock {
  timezone: string;
  rolloverHour: number;
}

/** One review session: the ordered queue (cards graded Again are appended), a cursor and the day's counters. */
export interface PassState {
  queue: string[];
  position: number;
  states: Record<string, CardState>;
  kinds: Record<string, "review" | "new">;
  counters: TodayCounters;
  /** Cards already counted against the daily limits in this pass. */
  counted: string[];
}

/**
 * Starts a pass. The server's `counters` already include cards reviewed earlier today; pass `counting` so those
 * cards (last reviewed this study day) are not counted a second time when graded again.
 */
export function createPass(cards: PassCard[], counters: TodayCounters, counting?: { clock: PassClock; now: Date }): PassState {
  const alreadyCounted = (card: PassCard): boolean =>
    counting !== undefined &&
    card.state.lastReview !== null &&
    studyDay(card.state.lastReview, counting.clock.timezone, counting.clock.rolloverHour) ===
      studyDay(counting.now, counting.clock.timezone, counting.clock.rolloverHour);
  return {
    queue: cards.map((card) => card.id),
    position: 0,
    states: Object.fromEntries(cards.map((card) => [card.id, card.state])),
    kinds: Object.fromEntries(cards.map((card) => [card.id, card.kind])),
    counters,
    counted: cards.filter(alreadyCounted).map((card) => card.id),
  };
}

export const currentCardId = (pass: PassState): string | undefined => pass.queue[pass.position];

/** A card still in a (re)learning step that falls due later in the same study day comes back this pass. */
export function shouldRequeue(next: CardState, now: Date, clock: PassClock): boolean {
  return (
    (next.state === "learning" || next.state === "relearning") &&
    studyDay(next.due, clock.timezone, clock.rolloverHour) === studyDay(now, clock.timezone, clock.rolloverHour)
  );
}

/** Pure: grades the current card, moves the cursor, counts it once and requeues it if it is still learning. */
export function gradeInPass(pass: PassState, rating: Rating, now: Date, clock: PassClock): PassState {
  const id = currentCardId(pass);
  if (id === undefined) return pass;
  const current = pass.states[id];
  if (!current) return pass;

  const next = gradeCard(current, rating, now);
  const firstTime = !pass.counted.includes(id);
  const isNew = pass.kinds[id] === "new";
  return {
    ...pass,
    queue: shouldRequeue(next, now, clock) ? [...pass.queue, id] : pass.queue,
    position: pass.position + 1,
    states: { ...pass.states, [id]: next },
    counters: firstTime
      ? isNew
        ? { ...pass.counters, newDone: pass.counters.newDone + 1 }
        : { ...pass.counters, reviewsDone: pass.counters.reviewsDone + 1 }
      : pass.counters,
    counted: firstTime ? [...pass.counted, id] : pass.counted,
  };
}
