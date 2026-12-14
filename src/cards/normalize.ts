/**
 * Normalises only what PDF extraction distorts: whitespace runs, soft hyphens,
 * line-break hyphenation and curly quotes. Case is never touched.
 */
export function normalizeText(text: string): string {
  return text
    .replace(/­/g, "")
    .replace(/(\p{L})-[ \t]*\r?\n[ \t]*(?=\p{L})/gu, "$1")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
