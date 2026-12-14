import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteCard, listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { FakeGenerator, JobTable } from "../../../src/generation";
import {
  getLibrary,
  importExtracted,
  listChapterOverview,
  listImportable,
  startGeneration,
} from "../../../src/library";

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });

function writeBook(root: string, slug: string) {
  const dir = join(root, slug);
  mkdirSync(dir, { recursive: true });
  const blocks = [block("The moon pulls on the sea.", 1), block("Spring tides are large.", 2)];
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks }));
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({ title: "Sea", page_count: 2, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }),
  );
}

let db: Database.Database;
let root: string;
let jobs: JobTable;

beforeEach(() => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  root = mkdtempSync(join(tmpdir(), "extracted-"));
  writeBook(root, "sea-sky");
  mkdirSync(join(root, "not-a-book"));
  jobs = new JobTable();
});

describe("library flow", () => {
  it("lists extracted directories that are not imported yet", async () => {
    expect(listImportable(db, root)).toEqual(["sea-sky"]);
    await importExtracted(db, root, "sea-sky");
    expect(listImportable(db, root)).toEqual([]);
  });

  it("refuses to import a slug that escapes the extracted root", async () => {
    await expect(importExtracted(db, root, "../etc")).rejects.toThrow(/slug/i);
  });

  it("refuses to import a directory that is not an extracted book", async () => {
    await expect(importExtracted(db, root, "not-a-book")).rejects.toThrow(/extracted book/i);
    await expect(importExtracted(db, root, "")).rejects.toThrow(/slug/i);
  });

  it("rejects a non-integer chapter number", async () => {
    await importExtracted(db, root, "sea-sky");
    await expect(startGeneration({ db, jobs, generator: new FakeGenerator() }, "sea-sky", Number.NaN)).rejects.toThrow(/chapter/i);
  });

  it("import -> generate -> delete keeps the library counts right", async () => {
    await importExtracted(db, root, "sea-sky");
    expect(getLibrary(db)).toEqual([{ id: "sea-sky", title: "Sea", chapterCount: 1, cardCount: 0 }]);
    expect(listChapterOverview(db, "sea-sky")).toMatchObject([{ number: 1, status: "not_read", cardCount: 0, inReview: true }]);

    const job = await startGeneration({ db, jobs, generator: new FakeGenerator() }, "sea-sky", 1);
    expect(job.status).toBe("running");
    await jobs.settled("sea-sky/1");

    expect(jobs.get("sea-sky/1")).toMatchObject({ status: "done", window: 1, windows: 1 });
    const overview = listChapterOverview(db, "sea-sky");
    expect(overview[0]).toMatchObject({ status: "generated" });
    expect(overview[0]?.cardCount).toBeGreaterThan(0);

    const [card] = listCards(db, { bookId: "sea-sky", chapter: 1 });
    expect(deleteCard(db, card?.id ?? "")).toBe(true);
    expect(getLibrary(db)[0]?.cardCount).toBe(overview[0]!.cardCount - 1);
  });

  it("marks the chapter read as soon as generation starts, and returns the same job twice", async () => {
    await importExtracted(db, root, "sea-sky");
    const deps = { db, jobs, generator: new FakeGenerator() };
    const first = await startGeneration(deps, "sea-sky", 1);
    const second = await startGeneration(deps, "sea-sky", 1);
    expect(second).toBe(first);
    expect(listChapterOverview(db, "sea-sky")[0]?.status).toBe("read");
    await jobs.settled("sea-sky/1");
  });

  it("rejects generation for an unknown chapter", async () => {
    await importExtracted(db, root, "sea-sky");
    await expect(startGeneration({ db, jobs, generator: new FakeGenerator() }, "sea-sky", 9)).rejects.toThrow(/chapter/i);
  });
});
