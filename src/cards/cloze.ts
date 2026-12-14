export interface ClozeSegment {
  text: string;
  hidden: boolean;
}

const DELETION = /\{\{c\d+::(.+?)(?:::.*?)?\}\}/g;

/** Splits Anki cloze text into visible and hidden segments (hints after a second `::` are dropped). */
export function splitCloze(text: string): ClozeSegment[] {
  const segments: ClozeSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(DELETION)) {
    if (match.index > last) segments.push({ text: text.slice(last, match.index), hidden: false });
    segments.push({ text: match[1] ?? "", hidden: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), hidden: false });
  return segments;
}
