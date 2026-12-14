import type { Block } from "../cards";
import type { CardLanguage } from "./types";

const SAMPLE_BLOCKS = 200;
const CJK_SHARE = 0.3;
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/;

/** Chooses the card language from a book's text: 30 % or more CJK characters in the first 200 text blocks means `zh-HK`, otherwise `en`. */
export function detectCardLanguage(blocks: Block[]): CardLanguage {
  const text = blocks
    .filter((block) => block.type !== "figure" && block.text.trim() !== "")
    .slice(0, SAMPLE_BLOCKS)
    .map((block) => block.text)
    .join("")
    .replace(/\s/g, "");
  if (text === "") return "en";
  const cjk = [...text].filter((char) => CJK.test(char)).length;
  return cjk / text.length >= CJK_SHARE ? "zh-HK" : "en";
}
