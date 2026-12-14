import type { CandidateCard, CardGenerator, GenerateRequest } from "./types";

/** Deterministic generator for E2E and demos (`GENERATOR=fake`): one card per paragraph, quoting it verbatim. */
export class FakeGenerator implements CardGenerator {
  async generate(request: GenerateRequest): Promise<CandidateCard[]> {
    return request.blocks
      .filter((block) => block.type === "paragraph" && block.text.trim())
      .map((block) => ({
        type: "qa" as const,
        front: `第 ${block.page} 頁講咩？${block.text.slice(0, 12)}…`,
        back: block.text.slice(0, 60),
        source_page: block.page,
        quote: block.text,
        tags: ["fake"],
      }));
  }
}
