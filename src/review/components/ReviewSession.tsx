"use client";

import { useCallback, useEffect, useState } from "react";
import { FigureThumb } from "../../cards/components/FigureThumb";
import { splitCloze } from "../../cards/cloze";
import { primaryButton, secondaryButton } from "../../core/components/styles";
import type { ReviewCardView } from "../../library/review";

interface Counters {
  newDone: number;
  newLimit: number;
  reviewsDone: number;
  reviewsLimit: number;
}

const GRADES = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
] as const;

export function ReviewSession({
  items: queue,
  counters: initial,
  newWaiting,
  grade,
}: {
  items: ReviewCardView[];
  counters: Counters;
  newWaiting: number;
  grade: (cardId: string, rating: 1 | 2 | 3 | 4) => Promise<void>;
}) {
  // The queue is frozen at mount: grading revalidates the route, and a fresh queue would shift the index.
  const [items] = useState(queue);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counters, setCounters] = useState(initial);
  const card = items[index];

  const answer = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!card || !revealed || busy) return;
      setBusy(true);
      setError(null);
      try {
        await grade(card.id, rating);
        setCounters((c) => (card.kind === "new" ? { ...c, newDone: c.newDone + 1 } : { ...c, reviewsDone: c.reviewsDone + 1 }));
        setIndex((i) => i + 1);
        setRevealed(false);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save the answer");
      } finally {
        setBusy(false);
      }
    },
    [card, revealed, busy, grade],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === " ") {
        event.preventDefault();
        if (card) setRevealed(true);
      } else if (["1", "2", "3", "4"].includes(event.key)) {
        void answer(Number(event.key) as 1 | 2 | 3 | 4);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, answer]);

  const status = (
    <p data-testid="counters" className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
      New {counters.newDone}/{counters.newLimit} · Reviews {counters.reviewsDone}/{counters.reviewsLimit}
    </p>
  );

  if (!card) {
    const limitReached = newWaiting > 0 && counters.newDone >= counters.newLimit;
    return (
      <div>
        {status}
        <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <h1 className="text-xl font-semibold">All done for today</h1>
          {limitReached && (
            <p data-testid="limit-reached" className="mt-2 text-zinc-600 dark:text-zinc-400">
              New-card limit reached ({counters.newDone}/{counters.newLimit}). {newWaiting} more new cards are waiting for tomorrow.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      {status}
      <p className="mb-2 text-xs text-zinc-500">
        {index + 1} / {items.length} · {card.kind}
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
            <p className="mt-4 break-words text-zinc-700 dark:text-zinc-300">{card.back}</p>
            {card.figure && <FigureThumb src={card.figure.url} caption={card.figure.caption} />}
            <blockquote className="mt-4 break-words border-l-2 border-zinc-300 pl-3 text-sm text-zinc-500 dark:border-zinc-600">
              “{card.quote}” <span className="whitespace-nowrap">· p.{card.sourcePage}</span>
            </blockquote>
          </div>
        )}
      </article>

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="sticky bottom-0 -mx-4 mt-4 bg-zinc-50/95 px-4 py-3 backdrop-blur dark:bg-zinc-950/95">
      {revealed ? (
        <div className="grid grid-cols-4 gap-2">
          {GRADES.map(({ rating, label }) => (
            <button
              key={rating}
              type="button"
              disabled={busy}
              onClick={() => void answer(rating)}
              className={`${secondaryButton} min-h-14 flex-col gap-0.5 px-1`}
              aria-label={`${label}, next in ${card.intervals[rating]}`}
            >
              <span>{label}</span>
              <span className="text-xs font-normal text-zinc-500">{card.intervals[rating]}</span>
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
