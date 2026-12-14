import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { getBookCardLanguage, importBook, listChapters, setBookCardLanguage } from "../../../src/books";
import { insertCard, listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { type CandidateCard, type CardGenerator, type GenerateRequest, regenerateChapter } from "../../../src/generation";
import { setChapterInReview, submitReview } from "../../../src/review";
import { Rating } from "../../../src/scheduling";

const text = "The moon pulls on the sea.";
const blocks = [{ type: "paragraph", text, page: 1, bbox: [0, 0, 1, 1] }];
const card = (front: string): CandidateCard => ({ type: "qa", front, back: "The sea.", source_page: 1, quote: text, tags: [] });

class Fake implements CardGenerator {
  requests: GenerateRequest[] = [];
  constructor(private readonly fronts: string[]) {}
  async generate(req: GenerateRequest) {
    this.requests.push(req);
    return this.fronts.map(card);
  }
}

let db: Database.Database;
let backups: number;
const backup = async () => {
  backups++;
  return "backup.sqlite";
};
beforeEach(async () => {
  backups = 0;
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  const dir = join(mkdtempSync(join(tmpdir(), "regen-")), "sea-sky");
  mkdirSync(dir);
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks }));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ title: "Sea", page_count: 1, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }));
  await importBook(db, dir);
  for (const front of ["舊問題一？", "舊問題二？"]) await insertCard(db, { ...card(front), book_id: "sea-sky", chapter: 1 });
});

describe("import detects the card language (D47)", () => {
  it("sets en for English text and keeps the owner's override on re-import", async () => {
    expect(getBookCardLanguage(db, "sea-sky")).toBe("en");
    setBookCardLanguage(db, "sea-sky", "zh-HK");
    const dir = (db.prepare("select source_dir from books where id = 'sea-sky'").get() as { source_dir: string }).source_dir;
    await importBook(db, dir);
    expect(getBookCardLanguage(db, "sea-sky")).toBe("zh-HK");
  });
});

describe("regenerateChapter", () => {
  it("dry run reports what it would delete and changes nothing", async () => {
    const generator = new Fake(["New question?"]);
    const outcome = await regenerateChapter(db, generator, "sea-sky", 1, { confirm: false, backup });
    expect(outcome).toEqual({ status: "dry-run", wouldDelete: 2 });
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(2);
    expect(generator.requests).toEqual([]);
    expect(backups).toBe(0);
  });

  it("refuses when a card has review history, deleting nothing and taking no backup", async () => {
    const [first] = listCards(db, { bookId: "sea-sky" });
    submitReview(db, first?.id as string, Rating.Good, new Date());
    const outcome = await regenerateChapter(db, new Fake(["New question?"]), "sea-sky", 1, { confirm: true, backup });
    expect(outcome).toEqual({ status: "refused", reviewedCards: 1 });
    expect(listCards(db, { bookId: "sea-sky" })).toHaveLength(2);
    expect(backups).toBe(0);
  });

  it("refuses on a review_log row alone (the card's state row is gone)", async () => {
    const [first] = listCards(db, { bookId: "sea-sky" });
    submitReview(db, first?.id as string, Rating.Good, new Date());
    db.prepare("delete from review_state").run();
    const outcome = await regenerateChapter(db, new Fake(["New question?"]), "sea-sky", 1, { confirm: true, backup });
    expect(outcome.status).toBe("refused");
  });

  it("takes a backup, deletes the chapter's cards and regenerates in the book's language", async () => {
    const generator = new Fake(["New question?"]);
    const outcome = await regenerateChapter(db, generator, "sea-sky", 1, { confirm: true, backup });
    expect(outcome.status).toBe("regenerated");
    expect(backups).toBe(1);
    expect(listCards(db, { bookId: "sea-sky" }).map((c) => c.front)).toEqual(["New question?"]);
    expect(generator.requests.every((r) => r.language === "en")).toBe(true);
    expect(listChapters(db, "sea-sky")[0]?.status).toBe("generated");
  });

  it("leaves the chapter's review switch alone", async () => {
    setChapterInReview(db, "sea-sky", 1, false);
    await regenerateChapter(db, new Fake(["New question?"]), "sea-sky", 1, { confirm: true, backup });
    expect(db.prepare("select enabled from chapter_review where book_id = 'sea-sky' and chapter = 1").get()).toEqual({ enabled: 0 });
  });

  it("leaves other chapters' cards alone", async () => {
    db.prepare("insert into chapters (book_id, number, title, path, first_page, last_page) values ('sea-sky', 2, 't', '/x', 1, 1)").run();
    db.prepare("insert into chapter_status (book_id, number) values ('sea-sky', 2)").run();
    db.prepare("insert into cards (id, book_id, chapter, type, front, back, source_page, quote) values ('other', 'sea-sky', 2, 'qa', 'f', 'b', 1, 'q')").run();
    await regenerateChapter(db, new Fake(["New question?"]), "sea-sky", 1, { confirm: true, backup });
    expect(listCards(db, { bookId: "sea-sky", chapter: 2 })).toHaveLength(1);
  });
});
