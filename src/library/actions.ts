import { join } from "node:path";
import type Database from "better-sqlite3";
import { getChapter, importBook, resolveWithin } from "../books";
import { type CardGenerator, type JobState, type JobTable, generateChapter } from "../generation";

export interface GenerationDeps {
  db: Database.Database;
  jobs: JobTable;
  generator: CardGenerator;
}

/** Imports `<root>/<slug>`; the slug may not point outside the extracted root. */
export async function importExtracted(db: Database.Database, root: string, slug: string): Promise<void> {
  const dir = resolveWithin(root, slug);
  if (!dir || slug.includes("/") || slug.includes("\\")) throw new Error(`Invalid book slug: ${slug}`);
  await importBook(db, join(root, slug));
}

/** Marks the chapter read and starts (or joins) its generation job. */
export async function startGeneration(deps: GenerationDeps, bookId: string, chapterNo: number): Promise<JobState> {
  const { db, jobs, generator } = deps;
  if (!(await getChapter(db, bookId, chapterNo))) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);
  const key = `${bookId}/${chapterNo}`;
  if (jobs.get(key)?.status !== "running") {
    db.prepare("update chapter_status set status = 'read' where book_id = ? and number = ? and status = 'not_read'").run(bookId, chapterNo);
  }
  return jobs.start(key, (onProgress) => generateChapter(db, generator, bookId, chapterNo, { onProgress }));
}
