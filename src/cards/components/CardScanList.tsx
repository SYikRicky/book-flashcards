"use client";

import { useEffect, useRef, useState } from "react";
import { secondaryButton } from "../../core/components/styles";
import { splitCloze } from "../cloze";
import { FigureThumb } from "./FigureThumb";

export interface ScanCard {
  id: string;
  type: "qa" | "cloze";
  front: string;
  back: string;
  quote: string;
  sourcePage: number;
  figureUrl?: string;
  figureCaption?: string;
}

const UNDO_MS = 5000;

export function CardScanList({ cards, remove }: { cards: ScanCard[]; remove: (id: string) => Promise<void> }) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [undoable, setUndoable] = useState<string[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const removeRef = useRef(remove);
  useEffect(() => {
    removeRef.current = remove;
  });

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const [id, timer] of pending) {
        clearTimeout(timer);
        void removeRef.current(id);
      }
      pending.clear();
    };
  }, []);

  function onDelete(id: string) {
    setHidden((prev) => new Set(prev).add(id));
    setUndoable((stack) => [...stack, id]);
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setUndoable((stack) => stack.filter((pending) => pending !== id));
        void removeRef.current(id);
      }, UNDO_MS),
    );
  }

  function onUndo() {
    const id = undoable.at(-1);
    if (id === undefined) return;
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setHidden((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setUndoable((stack) => stack.slice(0, -1));
  }

  const visible = cards.filter((card) => !hidden.has(card.id));
  const minutes = Math.max(1, Math.ceil(visible.length / 3));

  return (
    <div>
      <p data-testid="card-count" className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
        {visible.length} cards · ~{minutes} min to scan
      </p>
      {visible.length === 0 && <p className="text-zinc-600 dark:text-zinc-400">No cards yet. Generate them from the chapter list.</p>}
      <ul className="flex flex-col gap-3">
        {visible.map((card) => (
          <li key={card.id} data-testid="card" className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="break-words font-medium">
              {card.type === "cloze"
                ? splitCloze(card.front).map((segment, i) =>
                    segment.hidden ? (
                      <mark key={i} className="rounded bg-amber-200 px-1 text-zinc-900 dark:bg-amber-400">
                        {segment.text}
                      </mark>
                    ) : (
                      <span key={i}>{segment.text}</span>
                    ),
                  )
                : card.front}
            </p>
            <p className="mt-2 whitespace-pre-line break-words text-zinc-700 dark:text-zinc-300">{card.back}</p>
            {card.figureUrl && <FigureThumb src={card.figureUrl} caption={card.figureCaption} quote={card.quote} />}
            <blockquote className="mt-3 break-words border-l-2 border-zinc-300 pl-3 text-sm text-zinc-500 dark:border-zinc-600">
              “{card.quote}” <span className="whitespace-nowrap">· p.{card.sourcePage}</span>
            </blockquote>
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={() => onDelete(card.id)} className={secondaryButton} aria-label={`Delete card: ${card.front}`}>
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
      {undoable.length > 0 && (
        <div role="status" className="fixed inset-x-4 bottom-4 mx-auto flex max-w-md items-center justify-between rounded-xl bg-zinc-900 px-4 py-2 text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
          <span>Card deleted</span>
          <button type="button" onClick={onUndo} className="min-h-11 px-3 font-medium underline">
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
