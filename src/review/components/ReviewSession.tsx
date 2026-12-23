"use client";

import { useCallback, useLayoutEffect, useState } from "react";
import { FigureThumb } from "../../cards/components/FigureThumb";
import { splitCloze } from "../../cards/cloze";
import { primaryButton, secondaryButton } from "../../core/components/styles";
import { formatInterval, previewIntervals, Rating, stateFromJson } from "../../scheduling";
import { newClientReviewId } from "../offline/clientId";
import { createPass, currentCardId, gradeInPass, type PassState } from "../pass";
import type { PendingReview } from "../syncQueue";
import type { ReviewPayload } from "../types";

const GRADES = [
  { rating: Rating.Again, label: "Again" },
  { rating: Rating.Hard, label: "Hard" },
  { rating: Rating.Good, label: "Good" },
  { rating: Rating.Easy, label: "Easy" },
] as const;

/** The queue as a pass, with grades that were made offline replayed on top. */
function startPass({ items, counters, clock }: ReviewPayload, pending: PendingReview[]): PassState {
  let pass = createPass(
    items.map((item) => ({ id: item.id, kind: item.kind, state: stateFromJson(item.state) })),
    counters,
    { clock, now: new Date() },
  );
  for (const review of pending) {
    if (currentCardId(pass) === review.cardId) pass = gradeInPass(pass, review.rating, new Date(review.reviewedAt), clock);
  }
  return pass;
}

export function ReviewSession({
  payload: initialPayload,
  pending,
  onGrade,
}: {
  payload: ReviewPayload;
  pending: PendingReview[];
  onGrade: (review: PendingReview) => void;
}) {
  // Frozen at mount: the pass lives in this component, and a refetched queue (which no longer holds cards that
  // were just graded Again) must never replace the cards or reshuffle the pass under the reader.
  const [payload] = useState(initialPayload);
  const [pass, setPass] = useState(() => startPass(payload, pending));
  const [revealed, setRevealed] = useState(false);
  const cardId = currentCardId(pass);
  const card = payload.items.find((item) => item.id === cardId);
  const { counters } = pass;

  const grade = useCallback(
    (rating: Rating) => {
      if (!cardId) return;
      const at = new Date();
      setPass((current) => gradeInPass(current, rating, at, payload.clock));
      setRevealed(false);
      onGrade({ clientReviewId: newClientReviewId(), cardId, rating, reviewedAt: at.toISOString() });
    },
    [cardId, payload.clock, onGrade],
  );

  // Layout effect: the listener must be re-bound in the same task that shows the new state, or a fast key press hits the old closure.
  useLayoutEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.key === " ") {
        event.preventDefault();
        if (cardId) setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(event.key)) {
        grade(Number(event.key) as Rating);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cardId, revealed, grade]);

  const status = (
    <p data-testid="counters" className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
      New {counters.newDone}/{counters.newLimit} · Reviews {counters.reviewsDone}/{counters.reviewsLimit}
    </p>
  );

  if (!card || !cardId) {
    const limitReached = payload.newWaiting > 0 && counters.newDone >= counters.newLimit;
    return (
      <div>
        {status}
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-semibold">All done for today</h1>
          {limitReached && (
            <p data-testid="limit-reached" className="mt-2 text-zinc-600 dark:text-zinc-400">
              New-card limit reached ({counters.newDone}/{counters.newLimit}). {payload.newWaiting} more new cards are waiting for tomorrow.
            </p>
          )}
        </div>
      </div>
    );
  }

  const state = pass.states[cardId] ?? stateFromJson(card.state);
  const now = new Date();
  const next = previewIntervals(state, now);
  const label = (rating: Rating) => formatInterval(now, next[rating]);

  return (
    <div>
      {status}
      <p className="mb-2 text-xs text-zinc-500">
        {pass.position + 1} / {pass.queue.length} · {card.kind}
      </p>
      <article data-testid="review-card" className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <p data-testid="front" className="break-words text-lg font-medium">
          {card.type === "cloze"
            ? splitCloze(card.front).map((segment, i) =>
                segment.hidden ? (
                  revealed ? (
                    <mark key={i} className="rounded bg-amber-200 px-1 text-zinc-900 dark:bg-amber-400">
                      {segment.text}
                    </mark>
                  ) : (
                    <span key={i}>[…]</span>
                  )
                ) : (
                  <span key={i}>{segment.text}</span>
                ),
              )
            : card.front}
        </p>
        {revealed && (
          <div data-testid="answer">
            <p className="mt-4 whitespace-pre-line break-words text-zinc-700 dark:text-zinc-300">{card.back}</p>
            {card.figure && <FigureThumb src={card.figure.url} caption={card.figure.caption} quote={card.quote} />}
            <blockquote className="mt-4 break-words border-l-2 border-zinc-300 pl-3 text-sm text-zinc-500 dark:border-zinc-600">
              “{card.quote}” <span className="whitespace-nowrap">· p.{card.sourcePage}</span>
            </blockquote>
          </div>
        )}
      </article>

      <div className="sticky bottom-0 -mx-4 mt-4 bg-zinc-50/95 px-4 py-3 backdrop-blur dark:bg-zinc-950/95">
        {revealed ? (
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map(({ rating, label: name }) => (
              <button
                key={rating}
                type="button"
                onClick={() => grade(rating)}
                className={`${secondaryButton} min-h-14 flex-col gap-0.5 px-1`}
                aria-label={`${name}, next in ${label(rating)}`}
              >
                <span>{name}</span>
                <span className="text-xs font-normal text-zinc-500">{label(rating)}</span>
              </button>
            ))}
          </div>
        ) : (
          <button type="button" onClick={() => setRevealed(true)} className={`${primaryButton} w-full`}>
            Show answer
          </button>
        )}
      </div>
      <p className="mt-3 hidden text-xs text-zinc-500 sm:block">Space reveals · 1 Again · 2 Hard · 3 Good · 4 Easy</p>
    </div>
  );
}
