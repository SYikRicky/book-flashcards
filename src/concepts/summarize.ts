import type { Card } from "../cards";
import type { ConceptEntry } from "./types";

const oneLine = (text: string): string => text.replaceAll(/\s*[\r\n]+\s*/g, " ").trim();

/** A chapter's concept entry, built only from the cards given (no model call); same cards in, same text out. */
export function buildConceptEntry(
  book: { id: string; title: string },
  chapter: { number: number; title: string },
  cards: Card[],
): ConceptEntry {
  const title = `${book.title} — Chapter ${chapter.number}: ${chapter.title}`;
  const lines = cards.map((card) => `- ${oneLine(card.front)} → ${oneLine(card.back)} (p.${card.source_page}: "${oneLine(card.quote)}")`);
  return { id: `book:${book.id}/chapter:${chapter.number}`, title, text: [title, "", ...lines].join("\n") };
}
