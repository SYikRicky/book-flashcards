import type { CandidateCard, CardGenerator, FigureCard, FigureCardGenerator, FigureRequest, GenerateRequest } from "./types";

/** Deterministic generator for E2E and demos (`GENERATOR=fake`): one card per paragraph (every second one a cloze), quoting it verbatim. */
export class FakeGenerator implements CardGenerator {
  async generate(request: GenerateRequest): Promise<CandidateCard[]> {
    const paragraphs = request.blocks.filter((block) => block.type === "paragraph" && block.text.trim());
    return paragraphs.map((block, index): CandidateCard => {
      const [firstWord = "", ...rest] = block.text.split(" ");
      const common = { source_page: block.page, quote: block.text, tags: ["fake"] };
      return index % 2 === 1
        ? { ...common, type: "cloze", front: `{{c1::${firstWord}}} ${rest.slice(0, 6).join(" ")}…`, back: firstWord }
        : { ...common, type: "qa", front: `第 ${block.page} 頁講咩？${block.text.slice(0, 12)}…`, back: block.text.slice(0, 60) };
    });
  }
}

/** Deterministic figure generator for E2E and demos: one card per figure, made from its caption. */
export class FakeFigureGenerator implements FigureCardGenerator {
  async generate({ caption }: FigureRequest): Promise<FigureCard[]> {
    return [{ type: "qa", front: `圖：${caption}`, back: caption, tags: ["fake"] }];
  }
}
