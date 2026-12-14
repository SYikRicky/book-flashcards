import { openDb } from "../core/db";
import { ClaudeCliGenerator } from "./claudeCliGenerator";
import { generateChapter } from "./generateChapter";

async function main(slug: string | undefined, chapter: string | undefined): Promise<void> {
  if (!slug || !chapter) throw new Error("usage: pnpm generate <bookSlug> <chapterNo>");
  const chapterNo = Number(chapter);
  if (!Number.isInteger(chapterNo)) throw new Error(`chapterNo must be an integer, got "${chapter}"`);
  const db = openDb();
  try {
    const result = await generateChapter(db, new ClaudeCliGenerator(), slug, chapterNo, {
      onProgress: ({ window, windows, inserted }) => console.error(`window ${window}/${windows}: ${inserted} cards so far`),
    });
    console.log(
      `${slug} ch.${chapter}: inserted ${result.inserted}, rejected ${result.rejected.length}, duplicates skipped ${result.skippedDuplicates}, over cap ${result.skippedOverCap}`,
    );
    for (const { card, reasons } of result.rejected) {
      console.error(`rejected "${card.front}": ${reasons.map((r) => r.code).join(", ")}`);
    }
  } finally {
    db.close();
  }
}

main(process.argv[2], process.argv[3]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
