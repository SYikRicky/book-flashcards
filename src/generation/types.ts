import type { CardLanguage } from "../books";
import type { Block, CardError, NewCard } from "../cards";

/** A card proposed by a generator: a `NewCard` before it is tied to a book and chapter. */
export type CandidateCard = Omit<NewCard, "book_id" | "chapter">;

export interface FailedCard {
  card: CandidateCard;
  reasons: CardError[];
}

export interface GenerateRequest {
  chapterTitle: string;
  /** One window of consecutive blocks; every quote must come verbatim from a single one of them. */
  blocks: Block[];
  /** Language of `front` and `back` (D47). The quote is always the book's original text. */
  language: CardLanguage;
  /** Card quota for this window, proportional to its text (see budget.ts). */
  cardsPerWindow: { min: number; max: number };
  /** Headings inside the window; each substantive one should get at least one card. */
  outline: string[];
  /** Set on the retry: return corrected versions of only these cards. */
  fixes?: FailedCard[];
}

export interface CardGenerator {
  generate(request: GenerateRequest): Promise<CandidateCard[]>;
}

export class GenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationError";
  }
}
