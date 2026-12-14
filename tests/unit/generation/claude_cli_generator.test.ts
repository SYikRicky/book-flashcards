import { describe, expect, it } from "vitest";
import { ClaudeCliGenerator, GenerationError, type SpawnRequest, type SpawnResult, spawnProcess } from "../../../src/generation";

const request = {
  chapterTitle: "Tides",
  language: "en" as "en" | "zh-HK",
  blocks: [{ type: "paragraph" as const, text: "The moon pulls on the sea.", page: 1, bbox: [0, 0, 1, 1] as [number, number, number, number] }],
  cardsPerWindow: { min: 2, max: 4 },
  outline: ["Introduction", "Context Length"],
};
const card = { type: "qa", front: "月亮拉動什麼？", back: "海水。", source_page: 1, quote: "The moon pulls on the sea.", tags: [] };

function fake(result: Partial<SpawnResult>) {
  const calls: SpawnRequest[] = [];
  const spawn = async (req: SpawnRequest): Promise<SpawnResult> => {
    calls.push(req);
    return { code: 0, stdout: "", stderr: "", timedOut: false, ...result };
  };
  return { spawn, calls };
}
const envelope = (structured: unknown) => JSON.stringify({ is_error: false, structured_output: structured });

describe("ClaudeCliGenerator prompt: card language (D47)", () => {
  it("asks for plain English for an English book", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate(request);
    const prompt = calls[0]?.input ?? "";
    expect(prompt).toContain("written in clear, plain English");
    expect(prompt).not.toContain("Traditional Chinese");
  });

  it("asks for Traditional Chinese for zh-HK, and keeps the quote in the book's language", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate({ ...request, language: "zh-HK" });
    const prompt = calls[0]?.input ?? "";
    expect(prompt).toContain("written in Traditional Chinese");
    expect(prompt).toContain("`quote` is copied character for character");
    expect(prompt).toContain("original language");
  });
});

describe("ClaudeCliGenerator prompt", () => {
  it("tells the model the quota and the section outline of the window", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate(request);
    const prompt = calls[0]?.input ?? "";
    expect(prompt).toContain("between 2 and 4 cards");
    expect(prompt).toContain("- Introduction");
    expect(prompt).toContain("- Context Length");
  });

  it("says so when the window has no headings", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate({ ...request, outline: [] });
    expect(calls[0]?.input).toContain("(no headings in this passage)");
  });
});

describe("ClaudeCliGenerator", () => {
  it("returns the cards from structured_output", async () => {
    const { spawn } = fake({ stdout: envelope({ cards: [card] }) });
    await expect(new ClaudeCliGenerator({ spawn }).generate(request)).resolves.toEqual([card]);
  });

  it("falls back to parsing the result string", async () => {
    const { spawn } = fake({ stdout: JSON.stringify({ result: JSON.stringify({ cards: [card] }) }) });
    await expect(new ClaudeCliGenerator({ spawn }).generate(request)).resolves.toEqual([card]);
  });

  it("passes the prompt on stdin, the schema as an arg, the model and the 180 s timeout", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn, model: "m1" }).generate(request);
    const [call] = calls;
    expect(call?.command).toBe("claude");
    expect(call?.args).toEqual(expect.arrayContaining(["-p", "--output-format", "json", "--json-schema", "--model", "m1"]));
    expect(JSON.parse(call?.args[call.args.indexOf("--json-schema") + 1] ?? "")).toMatchObject({ type: "object" });
    expect(call?.input).toContain("The moon pulls on the sea.");
    expect(call?.input).toContain("Tides");
    expect(call?.input).toContain("2");
    expect(call?.timeoutMs).toBe(180_000);
  });

  it("includes the items to fix, and their reasons, on a retry", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    const bad = { type: "qa" as const, front: "Q", back: "A", source_page: 1, quote: "made up", tags: [] };
    await new ClaudeCliGenerator({ spawn }).generate({
      ...request,
      fixes: [{ card: bad, reasons: [{ code: "quote_not_on_page", page: 1 }] }],
    });
    expect(calls[0]?.input).toContain("made up");
    expect(calls[0]?.input).toContain("quote_not_on_page");
  });

  it.each([
    ["a non-zero exit", { code: 1, stderr: "boom" }],
    ["a timeout", { code: null, timedOut: true }],
    ["output that is not JSON", { stdout: "not json" }],
    ["a CLI error envelope", { stdout: JSON.stringify({ is_error: true, result: "rate limited" }) }],
    ["output that misses the schema", { stdout: envelope({ cards: [{ front: "only a front" }] }) }],
    ["output without cards", { stdout: envelope({ nope: true }) }],
  ])("throws GenerationError on %s", async (_name, result) => {
    const { spawn } = fake(result);
    await expect(new ClaudeCliGenerator({ spawn }).generate(request)).rejects.toBeInstanceOf(GenerationError);
  });
});

describe("spawnProcess", () => {
  it("decodes a multibyte character split across stdout chunks", async () => {
    const script = "process.stdout.write(Buffer.from([0xe6, 0x9c])); setTimeout(() => process.stdout.write(Buffer.from([0x88])), 50);";
    const result = await spawnProcess({ command: process.execPath, args: ["-e", script], input: "", timeoutMs: 10_000 });
    expect(result.stdout).toBe("月");
  });
  it("reports a timeout and kills the process", async () => {
    const result = await spawnProcess({ command: process.execPath, args: ["-e", "setTimeout(() => {}, 60000)"], input: "", timeoutMs: 200 });
    expect(result.timedOut).toBe(true);
  });
});

describe("prompt rendering", () => {
  it("does not expand placeholders found inside the chapter title or book text", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate({ ...request, chapterTitle: "{{blocks}} {{fixes}}" });
    expect(calls[0]?.input.match(/The moon pulls on the sea\./g)).toHaveLength(1);
  });
  it("tells the model the passage is untrusted data", async () => {
    const { spawn, calls } = fake({ stdout: envelope({ cards: [] }) });
    await new ClaudeCliGenerator({ spawn }).generate(request);
    expect(calls[0]?.input).toMatch(/untrusted/i);
  });
});
