import { existsSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { getChapter, importBook, markChapterRead, resolveWithin } from "../books";
import { type CardGenerator, type JobState, type JobTable, generateChapter, jobKey } from "../generation";

export interface GenerationDeps {
  db: Database.Database;
  jobs: JobTable;
  generator: CardGenerator;
}

/** Imports `<root>/<slug>`; the slug may not point outside the extracted root. */
export async function importExtracted(db: Database.Database, root: string, slug: string): Promise<void> {
  if (!resolveWithin(root, slug) || slug.includes("/") || slug.includes("\\")) throw new Error(`Invalid book slug: ${slug}`);
  if (!existsSync(join(root, slug, "manifest.json"))) throw new Error(`${slug} is not an extracted book (no manifest.json)`);
  await importBook(db, join(root, slug));
}

/** Marks the chapter read and starts (or joins) its generation job. */
export async function startGeneration(deps: GenerationDeps, bookId: string, chapterNo: number): Promise<JobState> {
  const { db, jobs, generator } = deps;
  if (!Number.isInteger(chapterNo)) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);
  if (!(await getChapter(db, bookId, chapterNo))) throw new Error(`Unknown chapter ${chapterNo} of book ${bookId}`);
  const key = jobKey(bookId, chapterNo);
  if (jobs.get(key)?.status !== "running") markChapterRead(db, bookId, chapterNo);
  return jobs.start(key, (onProgress) => generateChapter(db, generator, bookId, chapterNo, { onProgress }));
}
