import { openDb } from "../core/db";
import { importBook } from "./import";

async function main(dir: string | undefined): Promise<void> {
  if (!dir) throw new Error("usage: pnpm import-book <extractedDir>");
  const db = openDb();
  try {
    const { bookId, chapterCount, pruned } = await importBook(db, dir);
    console.log(`imported ${bookId}: ${chapterCount} chapters${pruned ? `, removed ${pruned} stale` : ""}`);
  } finally {
    db.close();
  }
}

main(process.argv[2]).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
