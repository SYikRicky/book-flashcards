/**
 * Normalises only what PDF extraction distorts: whitespace runs, soft hyphens,
 * line-break hyphenation and curly quotes. Case is never touched. A hyphen at a line break is
 * joined by default (`inter-\nnational` -> `international`) or kept with `"keep"` (`well-\nknown` -> `well-known`).
 */
export function normalizeText(text: string, lineBreakHyphen: "join" | "keep" = "join"): string {
  return text
    .replace(/­/g, "")
    .replace(/(\p{L})-[ \t]*\r?\n[ \t]*(?=\p{L})/gu, lineBreakHyphen === "keep" ? "$1-" : "$1")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
