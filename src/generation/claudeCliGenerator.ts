import type { Block } from "../cards";
import { CARD_LANGUAGE_RULES, ClaudeCli, type ClaudeCliOptions, fill, readPrompt } from "./claudeCli";
import type { CandidateCard, CardGenerator, GenerateRequest } from "./types";

const CARD_SCHEMA = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { enum: ["qa", "cloze"] },
          front: { type: "string" },
          back: { type: "string" },
          source_page: { type: "integer" },
          quote: { type: "string" },
          figure_path: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["type", "front", "back", "source_page", "quote", "tags"],
      },
    },
  },
  required: ["cards"],
};

const renderBlock = (block: Block): string =>
  block.type === "figure"
    ? `[page ${block.page}] FIGURE figure_path=${block.figure_path ?? ""}\n${block.caption ?? block.text}`
    : `[page ${block.page}] ${block.text}`;

const isCandidate = (value: unknown): value is CandidateCard => {
  const card = value as Record<string, unknown> | null;
  return (
    typeof card === "object" &&
    card !== null &&
    (card.type === "qa" || card.type === "cloze") &&
    typeof card.front === "string" &&
    typeof card.back === "string" &&
    Number.isInteger(card.source_page) &&
    typeof card.quote === "string" &&
    Array.isArray(card.tags) &&
    (card.figure_path === undefined || typeof card.figure_path === "string")
  );
};

/** Generates cards from text with the local `claude` CLI, all tools disabled. */
export class ClaudeCliGenerator implements CardGenerator {
  private readonly cli: ClaudeCli;

  constructor(options: ClaudeCliOptions = {}) {
    this.cli = new ClaudeCli(options);
  }

  generate(request: GenerateRequest): Promise<CandidateCard[]> {
    return this.cli.requestCards({ input: this.renderPrompt(request), schema: CARD_SCHEMA, flags: ["--tools", ""] }, isCandidate);
  }

  private renderPrompt(request: GenerateRequest): string {
    const failed = (request.fixes ?? [])
      .map(({ card, reasons }) => `${JSON.stringify(card)}\nproblems: ${reasons.map((r) => r.code).join(", ")}`)
      .join("\n\n");
    return fill(readPrompt("generate.md"), {
      chapter_title: request.chapterTitle,
      card_language: CARD_LANGUAGE_RULES[request.language],
      min: String(request.cardsPerWindow.min),
      max: String(request.cardsPerWindow.max),
      outline: request.outline.length ? request.outline.map((heading) => `- ${heading}`).join("\n") : "(no headings in this passage)",
      blocks: request.blocks.map(renderBlock).join("\n---\n"),
      fixes: failed ? fill(readPrompt("fix.md"), { failed }) : "",
    });
  }
}
