import { openDb } from "../core/db";
import { ClaudeCliGenerator } from "./claudeCliGenerator";
import { ClaudeFigureGenerator } from "./figures/claudeFigureGenerator";
import { describeFigureRun } from "./figures/generateFigureCards";
import { fillGaps } from "./gaps";
import { generateChapter } from "./generateChapter";

async function main(slug: string | undefined, chapter: string | undefined, flag: string | undefined): Promise<void> {
  if (!slug || !chapter || (flag !== undefined && flag !== "--fill-gaps")) throw new Error("usage: pnpm generate <bookSlug> <chapterNo> [--fill-gaps]");
  const chapterNo = Number(chapter);
  if (!Number.isInteger(chapterNo)) throw new Error(`chapterNo must be an integer, got "${chapter}"`);
  const db = openDb();
  try {
    if (flag === "--fill-gaps") {
      const gaps = await fillGaps(db, new ClaudeCliGenerator(), slug, chapterNo);
      console.log(`${slug} ch.${chapter}: gap fill inserted ${gaps.inserted}, rejected ${gaps.rejected.length}, sections filled: ${gaps.filled.join("; ") || "none"}`);
      return;
    }
    const result = await generateChapter(db, new ClaudeCliGenerator(), slug, chapterNo, {
      figureGenerator: new ClaudeFigureGenerator(),
      onProgress: ({ window, windows, inserted }) => console.error(`window ${window}/${windows}: ${inserted} cards so far`),
    });
    console.log(
      `${slug} ch.${chapter}: inserted ${result.inserted}, rejected ${result.rejected.length}, duplicates skipped ${result.skippedDuplicates}, over cap ${result.skippedOverCap}, gap-filled ${result.gapFilled}${result.gapSections.length ? ` (${result.gapSections.join("; ")})` : ""}`,
    );
    if (result.figures) console.log(describeFigureRun(result.figures));
    for (const { card, reasons } of result.rejected) {
      console.error(`rejected "${card.front}": ${reasons.map((r) => r.code).join(", ")}`);
    }
  } finally {
    db.close();
  }
}

main(process.argv[2], process.argv[3], process.argv[4]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
