import { describe, expect, it } from "vitest";
import { normalizeText } from "../../../src/cards";

describe("normalizeText", () => {
  it("collapses whitespace runs", () => {
    expect(normalizeText("a  b\n\tc")).toBe("a b c");
  });
  it("removes soft hyphens", () => {
    expect(normalizeText("inter­national")).toBe("international");
  });
  it("joins line-break hyphenation", () => {
    expect(normalizeText("inter-\nnational")).toBe("international");
  });
  it("can keep the hyphen at a line break", () => {
    expect(normalizeText("well-\nknown", "keep")).toBe("well-known");
  });
  it("keeps a real hyphen inside a line", () => {
    expect(normalizeText("well-known")).toBe("well-known");
  });
  it("maps curly quotes to straight", () => {
    expect(normalizeText("“it’s” ‘x’")).toBe("\"it's\" 'x'");
  });
  it("is case-sensitive", () => {
    expect(normalizeText("Abc")).toBe("Abc");
  });
});
