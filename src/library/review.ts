import type Database from "better-sqlite3";
import { getChapter } from "../books";
import { type Card, figureCaption, figureUrl } from "../cards";
import { getCardState, getTodayCounters, getTodayQueue, type TodayCounters } from "../review";
import { formatInterval, previewIntervals, Rating } from "../scheduling";

export interface ReviewCardView {
  id: string;
  kind: "review" | "new";
  type: "qa" | "cloze";
  front: string;
  back: string;
  quote: string;
  sourcePage: number;
  figure?: { url: string; caption?: string | undefined };
  /** Label of the next interval under each grade, e.g. `{ 1: "1m", 3: "10m" }`. */
  intervals: Record<Rating, string>;
}

export interface ReviewPayload {
  items: ReviewCardView[];
  counters: TodayCounters;
  /** New cards that exist but are held back by today's new-card limit. */
  newWaiting: number;
}

/** Everything the review screen needs for today: the queue as displayable cards plus the day's counters. */
export async function getReviewPayload(db: Database.Database, now: Date): Promise<ReviewPayload> {
  const queue = getTodayQueue(db, now);
  const cards = new Map<string, Card>();
  const rows = db
    .prepare(`select * from cards where id in (${queue.map(() => "?").join(",") || "null"})`)
    .all(...queue.map((item) => item.cardId)) as (Omit<Card, "tags" | "figure_path"> & { tags: string; figure_path: string | null })[];
  for (const { tags, figure_path, ...row } of rows) {
    cards.set(row.id, { ...row, tags: JSON.parse(tags) as string[], ...(figure_path ? { figure_path } : {}) });
  }

  const captions = new Map<string, Awaited<ReturnType<typeof getChapter>>>();
  const items: ReviewCardView[] = [];
  for (const { cardId, kind } of queue) {
    const card = cards.get(cardId);
    if (!card) continue;
    const key = `${card.book_id}/${card.chapter}`;
    if (card.figure_path && !captions.has(key)) captions.set(key, await getChapter(db, card.book_id, card.chapter));
    const chapter = captions.get(key);
    const preview = previewIntervals(getCardState(db, cardId, now), now);
    items.push({
      id: card.id,
      kind,
      type: card.type,
      front: card.front,
      back: card.back,
      quote: card.quote,
      sourcePage: card.source_page,
      ...(card.figure_path
        ? { figure: { url: figureUrl(card.book_id, card.figure_path), caption: chapter ? figureCaption(chapter, card.figure_path) : undefined } }
        : {}),
      intervals: {
        [Rating.Again]: formatInterval(now, preview[Rating.Again]),
        [Rating.Hard]: formatInterval(now, preview[Rating.Hard]),
        [Rating.Good]: formatInterval(now, preview[Rating.Good]),
        [Rating.Easy]: formatInterval(now, preview[Rating.Easy]),
      },
    });
  }

  const unseen = db.prepare("select count(*) from cards c left join review_state s on s.card_id = c.id where s.card_id is null").pluck().get() as number;
  return { items, counters: getTodayCounters(db, now), newWaiting: unseen - items.filter((item) => item.kind === "new").length };
}
