import { normalizeText } from "./normalize";
import type { CardError, Chapter, NewCard, ValidationResult } from "./types";

const CLOZE = /\{\{c\d+::.+?\}\}/;

const containsQuote = (blockText: string, quote: string): boolean =>
  normalizeText(blockText).includes(quote) || normalizeText(blockText, "keep").includes(quote);

/** Checks a card against the chapter it cites (D8, D25): pure, returns every failed rule. */
export function validateCard(card: Partial<NewCard>, chapter: Chapter): ValidationResult {
  const reasons: CardError[] = [];
  const front = card.front ?? "";
  const back = card.back ?? "";

  if (card.type !== "qa" && card.type !== "cloze") reasons.push({ code: "invalid_type" });
  if (!front.trim()) reasons.push({ code: "empty_front" });
  if (!back.trim()) reasons.push({ code: "empty_back" });
  if (card.type === "cloze" && !CLOZE.test(front)) reasons.push({ code: "cloze_without_deletion" });
  if (card.type === "qa" && (CLOZE.test(front) || CLOZE.test(back))) reasons.push({ code: "qa_has_cloze_syntax" });

  const quote = normalizeText(card.quote ?? "");
  if (!quote) reasons.push({ code: "missing_quote" });

  const page = card.source_page;
  if (page === undefined) {
    reasons.push({ code: "missing_page" });
  } else {
    const onPage = chapter.blocks.filter((block) => block.page === page);
    if (onPage.length === 0) {
      reasons.push({ code: "page_not_in_chapter", page });
    } else {
      if (quote && !onPage.some((block) => containsQuote(block.text, quote))) {
        reasons.push({ code: "quote_not_on_page", page });
      }
      const figure = card.figure_path;
      if (figure !== undefined && !onPage.some((block) => block.type === "figure" && block.figure_path === figure)) {
        reasons.push({ code: "figure_not_on_page", page, figure_path: figure });
      }
    }
  }

  return reasons.length === 0 ? { ok: true } : { ok: false, reasons };
}
