import { spawn as spawnChild } from "node:child_process";
import { readFileSync } from "node:fs";
import type { CardLanguage } from "../books";
import type { Block } from "../cards";
import { fromProjectRoot } from "../core/paths";
import { type CandidateCard, type CardGenerator, GenerationError, type GenerateRequest } from "./types";

export interface SpawnRequest {
  command: string;
  args: string[];
  input: string;
  timeoutMs: number;
}
export interface SpawnResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}
export type Spawner = (request: SpawnRequest) => Promise<SpawnResult>;

const TIMEOUT_MS = 180_000;
const readPrompt = (name: string) => readFileSync(fromProjectRoot("src/generation/prompts", name), "utf8");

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

/** Runs a child process, feeding `input` on stdin and killing it after `timeoutMs`. */
export const spawnProcess: Spawner = ({ command, args, input, timeoutMs }) =>
  new Promise((resolve, reject) => {
    const child = spawnChild(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.stdin.on("error", () => {}); // the CLI may exit before reading stdin; its exit code reports why
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new GenerationError(`could not run ${command}: ${error.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.end(input);
  });

/** Fills `{{name}}` placeholders in one pass, so substituted text is never re-expanded. */
const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => values[name] ?? match);

const renderBlock = (block: Block): string =>
  block.type === "figure"
    ? `[page ${block.page}] FIGURE figure_path=${block.figure_path ?? ""}\n${block.caption ?? block.text}`
    : `[page ${block.page}] ${block.text}`;

const CARD_LANGUAGE_RULES: Record<CardLanguage, string> = {
  en: "clear, plain English",
  "zh-HK": "Traditional Chinese; Cantonese phrasing is welcome",
};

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

/** Generates cards by calling the local `claude -p` CLI; the spawner is injectable so tests never run it. */
export class ClaudeCliGenerator implements CardGenerator {
  private readonly spawn: Spawner;
  private readonly command: string;
  private readonly model: string | undefined;
  private readonly timeoutMs: number;

  constructor(options: { spawn?: Spawner; command?: string; model?: string; timeoutMs?: number } = {}) {
    this.spawn = options.spawn ?? spawnProcess;
    this.command = options.command ?? "claude";
    this.model = options.model ?? process.env.CLAUDE_MODEL;
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  async generate(request: GenerateRequest): Promise<CandidateCard[]> {
    const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(CARD_SCHEMA), "--tools", ""];
    if (this.model) args.push("--model", this.model);
    const result = await this.spawn({ command: this.command, args, input: this.renderPrompt(request), timeoutMs: this.timeoutMs });

    if (result.timedOut) throw new GenerationError(`claude timed out after ${this.timeoutMs} ms`);
    if (result.code !== 0) throw new GenerationError(`claude exited with ${result.code}: ${result.stderr.slice(-300)}`);
    return this.parse(result.stdout);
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

  private parse(stdout: string): CandidateCard[] {
    let payload: unknown;
    try {
      const envelope = JSON.parse(stdout) as { is_error?: boolean; result?: string; structured_output?: unknown };
      if (envelope.is_error) throw new GenerationError(`claude reported an error: ${envelope.result}`);
      payload = envelope.structured_output ?? JSON.parse(envelope.result ?? "");
    } catch (error) {
      if (error instanceof GenerationError) throw error;
      throw new GenerationError("claude output is not valid JSON");
    }
    const cards = (payload as { cards?: unknown } | null)?.cards;
    if (!Array.isArray(cards) || !cards.every(isCandidate)) throw new GenerationError("claude output does not match the card schema");
    return cards;
  }
}
