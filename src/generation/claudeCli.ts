import { spawn as spawnChild } from "node:child_process";
import { readFileSync } from "node:fs";
import type { CardLanguage } from "../books";
import { fromProjectRoot } from "../core/paths";
import { GenerationError } from "./types";

export interface SpawnRequest {
  command: string;
  args: string[];
  input: string;
  timeoutMs: number;
  /** Working directory of the child; the current one when absent. */
  cwd?: string;
}
export interface SpawnResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}
export type Spawner = (request: SpawnRequest) => Promise<SpawnResult>;

export interface ClaudeCliOptions {
  spawn?: Spawner;
  command?: string;
  model?: string;
  timeoutMs?: number;
}

const TIMEOUT_MS = 180_000;
export const readPrompt = (name: string): string => readFileSync(fromProjectRoot("src/generation/prompts", name), "utf8");

/** Runs a child process, feeding `input` on stdin and killing it after `timeoutMs`. */
export const spawnProcess: Spawner = ({ command, args, input, timeoutMs, cwd }) =>
  new Promise((resolve, reject) => {
    const child = spawnChild(command, args, { stdio: ["pipe", "pipe", "pipe"], cwd });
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
export const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{\{(\w+)\}\}/g, (match, name: string) => values[name] ?? match);

export const CARD_LANGUAGE_RULES: Record<CardLanguage, string> = {
  en: "clear, plain English",
  "zh-HK": "Traditional Chinese; Cantonese phrasing is welcome",
};

/** Runs the local `claude -p` CLI for one schema-shaped answer; the spawner is injectable so tests never run it. */
export class ClaudeCli {
  private readonly spawn: Spawner;
  private readonly command: string;
  private readonly model: string | undefined;
  private readonly timeoutMs: number;

  constructor(options: ClaudeCliOptions = {}) {
    this.spawn = options.spawn ?? spawnProcess;
    this.command = options.command ?? "claude";
    this.model = options.model ?? process.env.CLAUDE_MODEL;
    this.timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  }

  /** Returns the `cards` array of the answer, once every item passes `isCard`. */
  async requestCards<T>(request: { input: string; schema: object; flags: string[]; cwd?: string }, isCard: (value: unknown) => value is T): Promise<T[]> {
    const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(request.schema), ...request.flags];
    if (this.model) args.push("--model", this.model);
    const result = await this.spawn({ command: this.command, args, input: request.input, timeoutMs: this.timeoutMs, cwd: request.cwd });

    if (result.timedOut) throw new GenerationError(`claude timed out after ${this.timeoutMs} ms`);
    if (result.code !== 0) throw new GenerationError(`claude exited with ${result.code}: ${result.stderr.slice(-300)}`);
    const cards = (parseEnvelope(result.stdout) as { cards?: unknown } | null)?.cards;
    if (!Array.isArray(cards) || !cards.every(isCard)) throw new GenerationError("claude output does not match the card schema");
    return cards;
  }
}

function parseEnvelope(stdout: string): unknown {
  try {
    const envelope = JSON.parse(stdout) as { is_error?: boolean; result?: string; structured_output?: unknown };
    if (envelope.is_error) throw new GenerationError(`claude reported an error: ${envelope.result}`);
    return envelope.structured_output ?? JSON.parse(envelope.result ?? "");
  } catch (error) {
    if (error instanceof GenerationError) throw error;
    throw new GenerationError("claude output is not valid JSON");
  }
}
