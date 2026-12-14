import { describe, expect, it } from "vitest";
import { splitCloze } from "../../../src/cards";

describe("splitCloze", () => {
  it("splits text around deletions and marks them hidden", () => {
    expect(splitCloze("The {{c1::moon}} pulls the {{c2::sea}}.")).toEqual([
      { text: "The ", hidden: false },
      { text: "moon", hidden: true },
      { text: " pulls the ", hidden: false },
      { text: "sea", hidden: true },
      { text: ".", hidden: false },
    ]);
  });
  it("drops the hint after :: inside a deletion", () => {
    expect(splitCloze("{{c1::引力::physics}}")).toEqual([{ text: "引力", hidden: true }]);
  });
  it("returns plain text as one visible segment", () => {
    expect(splitCloze("no deletions")).toEqual([{ text: "no deletions", hidden: false }]);
  });
  it("returns nothing for an empty string", () => {
    expect(splitCloze("")).toEqual([]);
  });
});
