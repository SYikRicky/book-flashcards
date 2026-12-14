import { describe, expect, it } from "vitest";
import { enqueueReview, flushPending, type PendingReview, type SendResult } from "../../../src/review";

const entry = (n: number): PendingReview => ({ clientReviewId: `r${n}`, cardId: `card${n}`, rating: 3, reviewedAt: `2026-12-14T0${n}:00:00.000Z` });

describe("enqueueReview", () => {
  it("appends in order and ignores a repeated clientReviewId", () => {
    const queue = enqueueReview(enqueueReview([], entry(1)), entry(2));
    expect(enqueueReview(queue, entry(1)).map((e) => e.clientReviewId)).toEqual(["r1", "r2"]);
  });
});

describe("flushPending", () => {
  const sender = (script: Record<string, SendResult>, log: string[] = []) => async (e: PendingReview) => {
    log.push(e.clientReviewId);
    return script[e.clientReviewId] ?? "ok";
  };

  it("sends in order and empties the queue", async () => {
    const log: string[] = [];
    const result = await flushPending([entry(1), entry(2), entry(3)], sender({}, log));
    expect(log).toEqual(["r1", "r2", "r3"]);
    expect(result).toEqual({ remaining: [], sent: 3, dropped: 0 });
  });

  it("on a network failure keeps the failed entry and everything after it", async () => {
    const result = await flushPending([entry(1), entry(2), entry(3)], sender({ r2: "retry" }));
    expect(result.remaining.map((e) => e.clientReviewId)).toEqual(["r2", "r3"]);
    expect(result.sent).toBe(1);
  });

  it("drops an entry the server refuses for good and carries on", async () => {
    const result = await flushPending([entry(1), entry(2), entry(3)], sender({ r2: "drop" }));
    expect(result).toEqual({ remaining: [], sent: 2, dropped: 1 });
  });

  it("replaying after a partial failure sends only what is left, each id once", async () => {
    const log: string[] = [];
    const first = await flushPending([entry(1), entry(2), entry(3)], sender({ r2: "retry" }, log));
    const second = await flushPending(first.remaining, sender({}, log));
    expect(log).toEqual(["r1", "r2", "r2", "r3"]);
    expect(second.remaining).toEqual([]);
  });

  it("does nothing for an empty queue", async () => {
    expect(await flushPending([], sender({}))).toEqual({ remaining: [], sent: 0, dropped: 0 });
  });
});
