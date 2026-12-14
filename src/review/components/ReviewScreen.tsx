"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOnline } from "../../core/hooks/useOnline";
import { addPending, listPending, removePending } from "../offline/pendingStore";
import { flushPending, type PendingReview } from "../syncQueue";
import type { ReviewPayload, SubmitReview } from "../types";
import { ReviewSession } from "./ReviewSession";

interface Loaded {
  payload: ReviewPayload;
  pending: PendingReview[];
}

async function fetchToday(): Promise<ReviewPayload> {
  const response = await fetch("/api/review/today", { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load today's queue (${response.status})`);
  return (await response.json()) as ReviewPayload;
}

/** Loads today's queue (from the network, or the service worker's copy when offline) and syncs grades back. */
export function ReviewScreen({ submit }: { submit: SubmitReview }) {
  const online = useOnline();
  const [loaded, setLoaded] = useState<Loaded | "failed" | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  // The latest submit action, kept in a ref so a new function identity never restarts loading or syncing.
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });
  const flushing = useRef(false);
  const again = useRef(false);

  const sendPending = useCallback(async () => {
    const pending = await listPending();
    const result = await flushPending(pending, async (review) => {
      try {
        const outcome = await submitRef.current(review.cardId, review.rating, review.clientReviewId, review.reviewedAt);
        return outcome.ok ? "ok" : "drop";
      } catch {
        return "retry";
      }
    });
    const stillWaiting = new Set(result.remaining.map((review) => review.clientReviewId));
    await removePending(pending.filter((review) => !stillWaiting.has(review.clientReviewId)).map((review) => review.clientReviewId));
    setWaiting((await listPending()).length);
    if (result.dropped > 0) setNotice(`${result.dropped} review${result.dropped === 1 ? "" : "s"} could not be saved (the card changed on the server).`);
  }, []);

  // One flush at a time; a request that arrives mid-flush makes it run once more, so no grade is left behind.
  const flush = useCallback(async () => {
    if (flushing.current) {
      again.current = true;
      return;
    }
    flushing.current = true;
    try {
      do {
        again.current = false;
        await sendPending();
      } while (again.current);
    } finally {
      flushing.current = false;
    }
  }, [sendPending]);

  useEffect(() => {
    let cancelled = false;
    // Send what is waiting first, so the fresh queue already reflects it; whatever is left is replayed on top.
    flush()
      .then(() => Promise.all([fetchToday(), listPending()]))
      .then(([payload, pending]) => {
        if (cancelled) return;
        setLoaded({ payload, pending });
        setWaiting(pending.length);
        if (navigator.onLine) for (const item of payload.items) if (item.figure) void fetch(item.figure.url).catch(() => undefined);
      })
      .catch(() => {
        if (!cancelled) setLoaded("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [flush]);

  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  // The server may be unreachable even though the browser is online: keep trying while reviews wait.
  useEffect(() => {
    if (!online || waiting === 0) return;
    const timer = setInterval(() => void flush(), 10_000);
    return () => clearInterval(timer);
  }, [online, waiting, flush]);

  const onGrade = useCallback(
    (review: PendingReview) => {
      void addPending(review)
        .then(() => listPending())
        .then((all) => setWaiting(all.length))
        .then(() => (navigator.onLine ? flush() : undefined));
    },
    [flush],
  );

  const status = (
    <>
      {!online && (
        <p role="status" data-testid="offline-banner" className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Offline — your answers are saved on this device and will sync when you are back online.
        </p>
      )}
      {waiting > 0 && (
        <p data-testid="sync-chip" className="mb-3 inline-block rounded-full bg-zinc-200 px-3 py-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          {waiting} review{waiting === 1 ? "" : "s"} waiting to sync
        </p>
      )}
      {notice && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{notice}</p>}
    </>
  );

  if (loaded === null) return <p className="text-sm text-zinc-500">Loading today’s cards…</p>;
  if (loaded === "failed") {
    return (
      <div>
        {status}
        <p data-testid="load-failed" className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          Today’s cards are not on this device yet. Open Review once while online and they will be saved for offline use.
        </p>
      </div>
    );
  }
  return (
    <div>
      {status}
      <ReviewSession payload={loaded.payload} pending={loaded.pending} onGrade={onGrade} />
    </div>
  );
}
