import { fromProjectRoot } from "../core/paths";
import { backupDb, openDb, pruneBackups } from "../core/db";
import { ClaudeCliGenerator } from "./claudeCliGenerator";
import { ClaudeFigureGenerator } from "./figures/claudeFigureGenerator";
import { describeFigureRun } from "./figures/generateFigureCards";
import { regenerateChapter } from "./regenerate";

async function main(slug: string | undefined, chapter: string | undefined, flag: string | undefined): Promise<void> {
  if (!slug || !chapter || (flag !== undefined && flag !== "--confirm")) throw new Error("usage: pnpm regenerate-chapter <slug> <chapterNo> [--confirm]");
  const chapterNo = Number(chapter);
  if (!Number.isInteger(chapterNo)) throw new Error(`chapterNo must be an integer, got "${chapter}"`);
  const db = openDb();
  try {
    const outcome = await regenerateChapter(db, new ClaudeCliGenerator(), slug, chapterNo, {
      figureGenerator: new ClaudeFigureGenerator(),
      confirm: flag === "--confirm",
      backup: async () => {
        const dir = fromProjectRoot("data", "backups");
        const file = await backupDb(db, dir, new Date());
        pruneBackups(dir, 14);
        return file;
      },
      onProgress: ({ window, windows }) => console.error(`window ${window}/${windows}`),
    });
    if (outcome.status === "dry-run") console.log(`${slug} ch.${chapter}: dry run, would delete ${outcome.wouldDelete} cards (add --confirm to do it)`);
    else if (outcome.status === "refused") {
      console.error(`${slug} ch.${chapter}: refused, ${outcome.reviewedCards} cards have review history; nothing deleted`);
      process.exitCode = 1;
    } else {
      const { result } = outcome;
      console.log(
        `${slug} ch.${chapter}: deleted ${outcome.deleted}, inserted ${result.inserted}, rejected ${result.rejected.length}, gap-filled ${result.gapFilled}; ${result.figures ? describeFigureRun(result.figures) : "no figures"}; backup ${outcome.backupFile}`,
      );
    }
  } finally {
    db.close();
  }
}

main(process.argv[2], process.argv[3], process.argv[4]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
