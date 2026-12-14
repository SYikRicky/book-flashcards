import { describe, expect, it } from "vitest";
import { validateCard, type Chapter, type NewCard } from "../../../src/cards";

const chapter: Chapter = {
  number: 1,
  title: "Tides",
  blocks: [
    { type: "heading", text: "Tides", page: 1, bbox: [0, 0, 1, 1] },
    { type: "paragraph", text: "The moon pulls on the sea.", page: 1, bbox: [0, 0, 1, 1] },
    {
      type: "paragraph",
      text: "Inter-\nnational shipping charts record the “spring tide”.",
      page: 2,
      bbox: [0, 0, 1, 1],
    },
    { type: "paragraph", text: "A well-\nknown fact about tides.", page: 2, bbox: [0, 0, 1, 1] },
    { type: "paragraph", text: "月亮令海水漲退。", page: 2, bbox: [0, 0, 1, 1] },
    {
      type: "figure",
      text: "",
      caption: "Fig. 1",
      figure_path: "figures/f1.png",
      page: 1,
      bbox: [0, 0, 1, 1],
    },
  ],
};

const qa: NewCard = {
  book_id: "b1",
  chapter: 1,
  type: "qa",
  front: "What pulls on the sea?",
  back: "The moon.",
  source_page: 1,
  quote: "The moon pulls on the sea.",
  tags: [],
};

const reasonsOf = (card: Partial<NewCard>) => {
  const result = validateCard(card, chapter);
  return result.ok ? [] : result.reasons.map((r) => r.code);
};

describe("validateCard", () => {
  it("accepts a valid QA card", () => {
    expect(validateCard(qa, chapter)).toEqual({ ok: true });
  });
  it("accepts a valid cloze card", () => {
    const card: NewCard = { ...qa, type: "cloze", front: "The {{c1::moon}} pulls on the sea.", back: "Tides" };
    expect(validateCard(card, chapter)).toEqual({ ok: true });
  });
  it("accepts a quote spanning a hyphenated line break and curly quotes", () => {
    const card = { ...qa, source_page: 2, quote: 'International shipping charts record the "spring tide".' };
    expect(validateCard(card, chapter)).toEqual({ ok: true });
  });
  it("matches a Chinese quote verbatim", () => {
    expect(validateCard({ ...qa, source_page: 2, quote: "月亮令海水漲退。" }, chapter)).toEqual({ ok: true });
  });
  it("rejects a paraphrase", () => {
    expect(reasonsOf({ ...qa, quote: "The moon tugs at the ocean." })).toEqual(["quote_not_on_page"]);
  });
  it("rejects a lower-cased quote", () => {
    expect(reasonsOf({ ...qa, quote: "the moon pulls on the sea." })).toEqual(["quote_not_on_page"]);
  });
  it("rejects the right quote on the wrong page", () => {
    expect(reasonsOf({ ...qa, source_page: 2 })).toEqual(["quote_not_on_page"]);
  });
  it("reports missing_quote", () => {
    expect(reasonsOf({ ...qa, quote: "  " })).toEqual(["missing_quote"]);
  });
  it("reports missing_page", () => {
    expect(reasonsOf({ ...qa, source_page: undefined })).toEqual(["missing_page"]);
  });
  it("reports page_not_in_chapter", () => {
    expect(reasonsOf({ ...qa, source_page: 9 })).toEqual(["page_not_in_chapter"]);
  });
  it("reports empty_front and empty_back", () => {
    expect(reasonsOf({ ...qa, front: " ", back: "" })).toEqual(["empty_front", "empty_back"]);
  });
  it("reports cloze_without_deletion", () => {
    expect(reasonsOf({ ...qa, type: "cloze" })).toEqual(["cloze_without_deletion"]);
  });
  it("reports qa_has_cloze_syntax", () => {
    expect(reasonsOf({ ...qa, front: "The {{c1::moon}}?" })).toEqual(["qa_has_cloze_syntax"]);
  });
  it("accepts a figure_path on the card's page", () => {
    expect(validateCard({ ...qa, figure_path: "figures/f1.png" }, chapter)).toEqual({ ok: true });
  });
  it("reports figure_not_on_page", () => {
    expect(reasonsOf({ ...qa, figure_path: "figures/other.png" })).toEqual(["figure_not_on_page"]);
    expect(reasonsOf({ ...qa, source_page: 2, quote: "月亮令海水漲退。", figure_path: "figures/f1.png" })).toEqual([
      "figure_not_on_page",
    ]);
  });
  it("reports invalid_type for a missing or unknown type", () => {
    expect(reasonsOf({ ...qa, type: undefined })).toEqual(["invalid_type"]);
    expect(reasonsOf({ ...qa, type: "essay" as never })).toEqual(["invalid_type"]);
  });
  it("treats an empty figure_path as present and invalid", () => {
    expect(reasonsOf({ ...qa, figure_path: "" })).toEqual(["figure_not_on_page"]);
  });
  it("matches a hyphenated compound split across lines, with the hyphen kept or joined", () => {
    const onPage2 = { ...qa, source_page: 2 };
    expect(validateCard({ ...onPage2, quote: "A well-known fact about tides." }, chapter)).toEqual({ ok: true });
    expect(validateCard({ ...onPage2, quote: "A wellknown fact about tides." }, chapter)).toEqual({ ok: true });
  });
  it("reports every reason at once", () => {
    expect(reasonsOf({ ...qa, front: "", quote: "nope", figure_path: "x.png" })).toEqual([
      "empty_front",
      "quote_not_on_page",
      "figure_not_on_page",
    ]);
  });
});
