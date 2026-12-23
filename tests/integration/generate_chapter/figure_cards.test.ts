import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { makePng } from "../../../e2e/png";
import { importBook } from "../../../src/books";
import { deleteCard, insertCard, listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { FakeGenerator, type FigureCard, type FigureCardGenerator, type FigureRequest, GenerationError, generateChapter, generateFigureCards, regenerateChapter } from "../../../src/generation";
import { submitReview } from "../../../src/review";
import { Rating } from "../../../src/scheduling";

const bbox = [0, 0, 1, 1];
const text = "The moon pulls on the sea.";
const figure = (n: number, page: number) => ({ type: "figure", text: `Figure ${n}. Diagram ${n}`, caption: `Figure ${n}. Diagram ${n}`, figure_path: `figures/figure-${n}.png`, ocr_text: `label ${n}`, page, bbox });
const blocks = [{ type: "paragraph", text, page: 1, bbox }, figure(1, 1), figure(2, 2), figure(3, 3), figure(4, 3)];

class Fake implements FigureCardGenerator {
  requests: FigureRequest[] = [];
  constructor(private readonly respond: (name: string) => FigureCard[] = (name) => [{ type: "qa", front: `Question on ${name}?`, back: "Answer.", tags: [] }]) {}
  async generate(request: FigureRequest) {
    this.requests.push(request);
    return this.respond(basename(request.imagePath));
  }
}

let db: Database.Database;
const run = (generator: FigureCardGenerator) => generateFigureCards(db, generator, "sea", 1);
const rows = (table: string) => db.prepare(`select * from ${table} order by 1`).all();

beforeEach(async () => {
  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  const dir = join(mkdtempSync(join(tmpdir(), "figs-")), "sea");
  mkdirSync(join(dir, "figures"), { recursive: true });
  for (const n of [1, 2, 3]) writeFileSync(join(dir, "figures", `figure-${n}.png`), makePng(200, 160));
  writeFileSync(join(dir, "figures", "figure-4.png"), makePng(90, 90));
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks }));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ title: "Sea", page_count: 3, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }));
  await importBook(db, dir);
  const old = await insertCard(db, { type: "qa", front: "Old card?", back: "Yes.", source_page: 1, quote: text, tags: [], book_id: "sea", chapter: 1 });
  if (old.ok) submitReview(db, old.card.id, Rating.Good, new Date());
});

describe("generateFigureCards", () => {
  it("adds cards that cite the caption, page and image of their figure", async () => {
    const generator = new Fake();
    const result = await run(generator);
    expect(result).toMatchObject({ eligible: 3, calls: 3, inserted: 3, empty: 0, rejected: [], failed: [] });
    expect(listCards(db, { bookId: "sea" }).slice(1).map((c) => [c.source_page, c.quote, c.figure_path])).toEqual([
      [1, "Figure 1. Diagram 1", "figures/figure-1.png"],
      [2, "Figure 2. Diagram 2", "figures/figure-2.png"],
      [3, "Figure 3. Diagram 3", "figures/figure-3.png"],
    ]);
    expect(generator.requests[0]).toMatchObject({ caption: "Figure 1. Diagram 1", ocrText: "label 1", paragraphs: [text], existingFronts: ["Old card?"], language: "en" });
    expect(generator.requests[1]?.existingFronts).toEqual(["Old card?", "Question on figure-1.png?"]);
  });

  it("leaves existing cards, review_state and review_log unchanged", async () => {
    const before = [listCards(db, { bookId: "sea" }), rows("review_state"), rows("review_log")];
    await run(new Fake());
    expect([listCards(db, { bookId: "sea" }).slice(0, 1), rows("review_state"), rows("review_log")]).toEqual(before);
  });

  it("makes no calls on a second run, even for figures that gave 0 cards or whose card was deleted", async () => {
    await run(new Fake((name) => (name === "figure-2.png" ? [] : [{ type: "qa", front: `Q ${name}?`, back: "A", tags: [] }])));
    deleteCard(db, listCards(db, { bookId: "sea" }).at(-1)?.id ?? "");
    const again = new Fake();
    expect(await run(again)).toMatchObject({ eligible: 3, calls: 0, inserted: 0 });
    expect(again.requests).toEqual([]);
  });

  it("reports a failing figure, keeps the others, and retries only that one next time", async () => {
    const flaky = new Fake((name) => {
      if (name === "figure-2.png") throw new GenerationError("timed out");
      return [{ type: "qa", front: `Q ${name}?`, back: "A", tags: [] }];
    });
    expect(await run(flaky)).toMatchObject({ inserted: 2, failed: [{ figurePath: "figures/figure-2.png", error: "timed out" }] });
    const again = new Fake();
    await run(again);
    expect(again.requests.map((r) => basename(r.imagePath))).toEqual(["figure-2.png"]);
  });

  it("does not store an invalid card, reports it, and tries that figure again next time", async () => {
    const result = await run(new Fake((name) => [{ type: "qa", front: name === "figure-1.png" ? " " : `Q ${name}?`, back: "A", tags: [] }]));
    expect(result).toMatchObject({ inserted: 2, rejected: [{ figurePath: "figures/figure-1.png", reasons: [{ code: "empty_front" }] }] });
    expect(await run(new Fake())).toMatchObject({ calls: 1, inserted: 1 });
  });

  it("stores none of a figure's cards when one of them is invalid, so the retry cannot pile up more than 2", async () => {
    const half = new Fake((name) => [{ type: "qa", front: `Good ${name}?`, back: "A", tags: [] }, { type: "qa", front: `Bad ${name}?`, back: "{{c1::A}}", tags: [] }]);
    expect(await run(half)).toMatchObject({ inserted: 0, rejected: [{}, {}, {}] });
    expect(listCards(db, { bookId: "sea" })).toHaveLength(1);
    expect(await run(new Fake())).toMatchObject({ calls: 3, inserted: 3 });
  });

  it("skips a front the chapter already has", async () => {
    expect(await run(new Fake(() => [{ type: "qa", front: "Old card?", back: "A", tags: [] }]))).toMatchObject({ inserted: 0, skippedDuplicates: 3 });
  });
});

describe("generateChapter runs the figures last", () => {
  it("gives the figure pass the text cards' fronts and reports its result", async () => {
    const figures = new Fake();
    const result = await generateChapter(db, new FakeGenerator(), "sea", 1, { figureGenerator: figures });
    expect(result.figures).toMatchObject({ calls: 3, inserted: 3 });
    expect(figures.requests[0]?.existingFronts.length).toBe(listCards(db, { bookId: "sea" }).length - 3);
  });
});

describe("regenerateChapter", () => {
  it("runs the figures again, since it deletes their cards", async () => {
    db.exec("delete from review_log; delete from review_state;");
    await run(new Fake());
    const figureGenerator = new Fake();
    await regenerateChapter(db, new FakeGenerator(), "sea", 1, { confirm: true, backup: async () => "b", figureGenerator });
    expect(figureGenerator.requests).toHaveLength(3);
  });
});
