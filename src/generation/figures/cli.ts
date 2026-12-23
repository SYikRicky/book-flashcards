import { openDb } from "../../core/db";
import { ClaudeFigureGenerator } from "./claudeFigureGenerator";
import { describeFigureRun, generateFigureCards } from "./generateFigureCards";

async function main(slug: string | undefined, chapter: string | undefined): Promise<void> {
  if (!slug || !chapter) throw new Error("usage: pnpm generate-figures <bookSlug> <chapterNo>");
  const chapterNo = Number(chapter);
  if (!Number.isInteger(chapterNo)) throw new Error(`chapterNo must be an integer, got "${chapter}"`);
  const db = openDb();
  try {
    const run = await generateFigureCards(db, new ClaudeFigureGenerator(), slug, chapterNo, (done, total) => console.error(`figure ${done}/${total}`));
    console.log(`${slug} ch.${chapter} ${describeFigureRun(run)}`);
    if (run.failed.length > 0 || run.rejected.length > 0) process.exitCode = 1;
  } finally {
    db.close();
  }
}

main(process.argv[2], process.argv[3]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
