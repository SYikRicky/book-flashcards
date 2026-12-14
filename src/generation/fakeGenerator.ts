import type { CandidateCard, CardGenerator, GenerateRequest } from "./types";

/** Deterministic generator for E2E and demos (`GENERATOR=fake`): one card per paragraph (every second one a cloze), quoting it verbatim. */
export class FakeGenerator implements CardGenerator {
  async generate(request: GenerateRequest): Promise<CandidateCard[]> {
    const paragraphs = request.blocks.filter((block) => block.type === "paragraph" && block.text.trim());
    const figureCards = request.blocks.flatMap((block): CandidateCard[] => {
      const quote = paragraphs.find((paragraph) => paragraph.page === block.page)?.text;
      return block.type === "figure" && block.figure_path && quote
        ? [{ type: "qa", front: `圖：${block.caption ?? ""}`, back: block.caption ?? "", source_page: block.page, quote, figure_path: block.figure_path, tags: ["fake"] }]
        : [];
    });
    const paragraphCards = paragraphs
      .map((block, index): CandidateCard => {
        const [firstWord = "", ...rest] = block.text.split(" ");
        const common = { source_page: block.page, quote: block.text, tags: ["fake"] };
        return index % 2 === 1
          ? { ...common, type: "cloze", front: `{{c1::${firstWord}}} ${rest.slice(0, 6).join(" ")}…`, back: firstWord }
          : { ...common, type: "qa", front: `第 ${block.page} 頁講咩？${block.text.slice(0, 12)}…`, back: block.text.slice(0, 60) };
      });
    // figure cards come second so a quota cut keeps them
    return [...paragraphCards.slice(0, 1), ...figureCards, ...paragraphCards.slice(1)];
  }
}
