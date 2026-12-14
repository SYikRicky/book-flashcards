/** Language cards are written in (D47); the quote always stays in the book's own language. */
export type CardLanguage = "en" | "zh-HK";

export type ChapterStatus = "not_read" | "read" | "generated";

export interface Book {
  id: string;
  title: string;
  page_count: number;
  extraction_version: string;
}

export interface ChapterRow {
  book_id: string;
  number: number;
  title: string;
  path: string;
  first_page: number;
  last_page: number;
  status: ChapterStatus;
}
