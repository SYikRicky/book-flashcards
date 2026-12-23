import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ClaudeFigureGenerator, type FigureRequest, GenerationError, type SpawnRequest, type SpawnResult } from "../../../src/generation";

const source = mkdtempSync(join(tmpdir(), "figures-"));
writeFileSync(join(source, "figure-7.png"), "image bytes");
writeFileSync(join(source, "figure-8.png"), "another image");

const request: FigureRequest = {
  chapterTitle: "Tides",
  language: "en",
  imagePath: join(source, "figure-7.png"),
  caption: "Figure 1-7. How the moon raises a tide",
  ocrText: "Moon\nBulge",
  paragraphs: ["The moon pulls on the sea."],
  existingFronts: ["What is a neap tide?"],
};
const card = { type: "qa", front: "What raises a tide?", back: "The moon's pull.", tags: ["tides"] };

/** Records each call and what the working directory held while it ran. */
function fake(cards: unknown, result: Partial<SpawnResult> = {}) {
  const calls: (SpawnRequest & { files: Record<string, string> })[] = [];
  const spawn = async (req: SpawnRequest): Promise<SpawnResult> => {
    const cwd = req.cwd ?? "";
    calls.push({ ...req, files: Object.fromEntries(readdirSync(cwd).map((name) => [name, readFileSync(join(cwd, name), "utf8")])) });
    return { code: 0, stdout: JSON.stringify({ is_error: false, structured_output: { cards } }), stderr: "", timedOut: false, ...result };
  };
  return { generator: new ClaudeFigureGenerator({ spawn }), calls };
}

describe("ClaudeFigureGenerator", () => {
  it("runs in a fresh directory holding only that image, and removes it afterwards", async () => {
    const { generator, calls } = fake([card]);
    await generator.generate(request);
    await generator.generate(request);
    expect(calls.map((call) => call.files)).toEqual([{ "figure.png": "image bytes" }, { "figure.png": "image bytes" }]);
    expect(calls[0]?.cwd).not.toBe(calls[1]?.cwd);
    expect(calls.some((call) => existsSync(call.cwd ?? ""))).toBe(false);
  });

  it("allows the Read tool only, confined to the working directory, with no settings, plugins or MCP servers", async () => {
    const { generator, calls } = fake([]);
    await generator.generate(request);
    const args = calls[0]?.args ?? [];
    expect(args[args.indexOf("--tools") + 1]).toBe("Read");
    expect(args).toEqual(expect.arrayContaining(["--restricted", "--safe-mode", "--strict-mcp-config"]));
    expect(args).not.toContain("--add-dir");
  });

  it("removes the directory when the call fails", async () => {
    const { generator, calls } = fake([], { code: 1, stderr: "boom" });
    await expect(generator.generate(request)).rejects.toThrow(GenerationError);
    expect(existsSync(calls[0]?.cwd ?? "")).toBe(false);
  });

  it("drops a figure_path, quote or page the model adds", async () => {
    const { generator } = fake([{ ...card, figure_path: "figures/figure-8.png", quote: "made up", source_page: 99 }]);
    expect(await generator.generate(request)).toEqual([card]);
  });

  it("accepts 0 cards, keeps at most 2, and rejects malformed output", async () => {
    expect(await fake([]).generator.generate(request)).toEqual([]);
    expect(await fake([card, card, card]).generator.generate(request)).toHaveLength(2);
    await expect(fake([{ front: "no back" }]).generator.generate(request)).rejects.toThrow(/schema/);
  });

  it("sends the caption, labels, neighbouring text, existing fronts and language, marked as untrusted", async () => {
    const { generator, calls } = fake([]);
    await generator.generate({ ...request, language: "zh-HK" });
    const prompt = calls[0]?.input ?? "";
    for (const part of [request.caption, "Moon\nBulge", "The moon pulls on the sea.", "- What is a neap tide?", "Traditional Chinese"]) expect(prompt).toContain(part);
    expect(prompt).toMatch(/untrusted/i);
    expect(prompt).not.toMatch(/\{\{(?!c1)\w+\}\}/);
  });
});
