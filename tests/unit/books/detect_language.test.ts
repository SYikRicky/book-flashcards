import { describe, expect, it } from "vitest";
import type { Block } from "../../../src/cards";
import { detectCardLanguage } from "../../../src/books";

const para = (text: string): Block => ({ type: "paragraph", text, page: 1, bbox: [0, 0, 1, 1] });
const english = "The moon pulls on the sea, and the tides follow it around the world.";
const chinese = "月亮拉動海水，潮汐跟住月亮喺世界各地起落。";

describe("detectCardLanguage", () => {
  it("is en for an English book", () => expect(detectCardLanguage([para(english), para(english)])).toBe("en"));
  it("is zh-HK for a Chinese book", () => expect(detectCardLanguage([para(chinese), para(chinese)])).toBe("zh-HK"));
  it("is en for no text at all", () => {
    expect(detectCardLanguage([])).toBe("en");
    expect(detectCardLanguage([para("   ")])).toBe("en");
  });
  it("is en for English with a few Chinese words (below 30 %)", () => {
    expect(detectCardLanguage([para(`${english} ${english} 潮汐`)])).toBe("en");
  });
  it("is zh-HK when Chinese is 30 % or more of the characters", () => {
    const mixed = `${"月".repeat(40)}${"a".repeat(90)}`; // 40 of 130 = 30.8 %
    expect(detectCardLanguage([para(mixed)])).toBe("zh-HK");
  });
  it("looks only at the first 200 text blocks", () => {
    const blocks = [...Array.from({ length: 200 }, () => para(english)), ...Array.from({ length: 400 }, () => para(chinese))];
    expect(detectCardLanguage(blocks)).toBe("en");
  });
  it("ignores figure blocks", () => {
    const figure: Block = { type: "figure", text: chinese.repeat(20), page: 1, bbox: [0, 0, 1, 1], figure_path: "f.png" };
    expect(detectCardLanguage([para(english), figure])).toBe("en");
  });
});
