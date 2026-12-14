import type { CardStateJson } from "../scheduling";
import type { PassClock } from "./pass";
import type { TodayCounters } from "./queue";

/** A card as the review screen receives it: content plus the FSRS state the client grades from. */
export interface ReviewCardView {
  id: string;
  kind: "review" | "new";
  type: "qa" | "cloze";
  front: string;
  back: string;
  quote: string;
  sourcePage: number;
  figure?: { url: string; caption?: string | undefined };
  state: CardStateJson;
}

/** Today's queue, as served by `/api/review/today` and cached by the service worker for offline review. */
export interface ReviewPayload {
  items: ReviewCardView[];
  counters: TodayCounters;
  /** New cards that exist but are held back by today's new-card limit. */
  newWaiting: number;
  /** Timezone and rollover the client needs to decide which cards come back in this pass. */
  clock: PassClock;
}

/** Result of storing one review on the server; `ok: false` means refused for good (do not retry). */
export type SubmitResult = { ok: true } | { ok: false; error: string };

export type SubmitReview = (cardId: string, rating: number, clientReviewId: string, reviewedAt: string) => Promise<SubmitResult>;
