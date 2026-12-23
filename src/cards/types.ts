export type CardType = "qa" | "cloze";

export interface Card {
  id: string;
  book_id: string;
  chapter: number;
  type: CardType;
  front: string;
  back: string;
  source_page: number;
  quote: string;
  figure_path?: string;
  tags: string[];
  created_at: string;
}

export type NewCard = Omit<Card, "id" | "created_at">;

export type BlockType = "paragraph" | "heading" | "figure" | "table";

/** One extracted block; `page` is 1-based, `bbox` is [left, bottom, right, top] in PDF points. */
export interface Block {
  type: BlockType;
  text: string;
  page: number;
  bbox: [number, number, number, number];
  figure_path?: string;
  caption?: string;
  /** Label text OCR read inside the figure; arrows, layout and maths symbols are lost. */
  ocr_text?: string;
}

export interface Chapter {
  number: number;
  title: string;
  blocks: Block[];
}

export type CardError =
  | { code: "invalid_type" }
  | { code: "missing_quote" }
  | { code: "missing_page" }
  | { code: "page_not_in_chapter"; page: number }
  | { code: "quote_not_on_page"; page: number }
  | { code: "empty_front" }
  | { code: "empty_back" }
  | { code: "cloze_without_deletion" }
  | { code: "qa_has_cloze_syntax" }
  | { code: "figure_not_on_page"; page: number; figure_path: string };

export type ValidationResult = { ok: true } | { ok: false; reasons: CardError[] };
