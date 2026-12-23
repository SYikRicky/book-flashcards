import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARD_LANGUAGE_RULES, ClaudeCli, type ClaudeCliOptions, fill, readPrompt } from "../claudeCli";
import type { FigureCard, FigureCardGenerator, FigureRequest } from "../types";

const MAX_CARDS = 2;
const IMAGE_NAME = "figure.png";

const FIGURE_CARD_SCHEMA = {
  type: "object",
  properties: {
    cards: {
      type: "array",
      maxItems: MAX_CARDS,
      items: {
        type: "object",
        properties: {
          type: { enum: ["qa", "cloze"] },
          front: { type: "string" },
          back: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["type", "front", "back", "tags"],
      },
    },
  },
  required: ["cards"],
};

/** Read is the only tool, `--restricted` confines it to the working directory, and nothing of the owner's setup is loaded. */
const SANDBOX_FLAGS = ["--tools", "Read", "--restricted", "--safe-mode", "--strict-mcp-config", "--no-session-persistence"];

const isFigureCard = (value: unknown): value is FigureCard => {
  const card = value as Record<string, unknown> | null;
  return (
    typeof card === "object" &&
    card !== null &&
    (card.type === "qa" || card.type === "cloze") &&
    typeof card.front === "string" &&
    typeof card.back === "string" &&
    Array.isArray(card.tags)
  );
};

/** Lets the local `claude` CLI look at one figure, in a throwaway directory that holds nothing but that image. */
export class ClaudeFigureGenerator implements FigureCardGenerator {
  private readonly cli: ClaudeCli;

  constructor(options: ClaudeCliOptions = {}) {
    this.cli = new ClaudeCli(options);
  }

  async generate(request: FigureRequest): Promise<FigureCard[]> {
    const cwd = await mkdtemp(join(tmpdir(), "figure-"));
    try {
      await copyFile(request.imagePath, join(cwd, IMAGE_NAME));
      const cards = await this.cli.requestCards({ input: renderPrompt(request), schema: FIGURE_CARD_SCHEMA, flags: SANDBOX_FLAGS, cwd }, isFigureCard);
      return cards.slice(0, MAX_CARDS).map(({ type, front, back, tags }) => ({ type, front, back, tags }));
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  }
}

const renderPrompt = (request: FigureRequest): string =>
  fill(readPrompt("figure.md"), {
    image: IMAGE_NAME,
    chapter_title: request.chapterTitle,
    card_language: CARD_LANGUAGE_RULES[request.language],
    caption: request.caption,
    ocr_text: request.ocrText || "(none)",
    paragraphs: request.paragraphs.join("\n\n") || "(none)",
    existing_fronts: request.existingFronts.map((front) => `- ${front}`).join("\n") || "(none)",
  });
