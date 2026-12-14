import type { Rating } from "../scheduling";

/** A grade made on the device, waiting to reach the server. `clientReviewId` makes replay safe. */
export interface PendingReview {
  clientReviewId: string;
  cardId: string;
  rating: Rating;
  reviewedAt: string;
}

/** `ok`: stored; `drop`: refused for good (do not retry); `retry`: try again later (offline, server down). */
export type SendResult = "ok" | "retry" | "drop";

export function enqueueReview(queue: PendingReview[], review: PendingReview): PendingReview[] {
  return queue.some((pending) => pending.clientReviewId === review.clientReviewId) ? queue : [...queue, review];
}

/** Sends pending reviews in order; stops at the first `retry` and keeps it and everything after it. */
export async function flushPending(
  pending: PendingReview[],
  send: (review: PendingReview) => Promise<SendResult>,
): Promise<{ remaining: PendingReview[]; sent: number; dropped: number }> {
  let sent = 0;
  let dropped = 0;
  for (const [index, review] of pending.entries()) {
    const result = await send(review);
    if (result === "retry") return { remaining: pending.slice(index), sent, dropped };
    if (result === "ok") sent++;
    else dropped++;
  }
  return { remaining: [], sent, dropped };
}
