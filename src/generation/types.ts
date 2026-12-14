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
  language: "zh-HK";
  cardsPerWindow: { min: number; max: number };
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
