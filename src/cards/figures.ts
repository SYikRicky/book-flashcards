import type { Chapter } from "./types";

/** The caption of the figure block with this `figure_path`, if the chapter has one. */
export function figureCaption(chapter: Chapter, figurePath: string): string | undefined {
  return chapter.blocks.find((block) => block.type === "figure" && block.figure_path === figurePath)?.caption || undefined;
}

/** Route that serves a book's figure file (see app/api/figures). */
export function figureUrl(bookId: string, figurePath: string): string {
  return `/api/figures/${bookId}/${figurePath.split("/").map(encodeURIComponent).join("/")}`;
}
