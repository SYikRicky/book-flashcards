import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { unzipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";
import { exportApkg } from "../../../src/export";
import { seedBook } from "../../helpers/cards";
import { openTestDb } from "../../helpers/seed";

let db: Database.Database;
let dir: string;
beforeEach(() => {
  db = openTestDb();
  dir = mkdtempSync(join(tmpdir(), "apkg-"));
  mkdirSync(join(dir, "figures"));
  writeFileSync(join(dir, "figures", "figure-1.png"), Buffer.from([137, 80, 78, 71, 1, 2, 3]));
});

async function open(bookId: string) {
  const files = unzipSync(await exportApkg(db, bookId));
  const collection = new Database(Buffer.from(files["collection.anki2"] as Uint8Array));
  return { files, collection };
}

describe("exportApkg", () => {
  it("is a zip with collection.anki2 and a media map", async () => {
    seedBook(db, "b", [{ id: "1", front: "f", back: "b" }], dir);
    const { files } = await open("b");
    expect(Object.keys(files).sort()).toEqual(["collection.anki2", "media"]);
    expect(JSON.parse(new TextDecoder().decode(files.media))).toEqual({});
  });

  it("holds one note per card and one Anki card per basic note", async () => {
    seedBook(db, "b", [
      { id: "1", front: "Q1", back: "A1", page: 4, quote: "the quote" },
      { id: "2", front: "Q2", back: "A2" },
    ], dir);
    const { collection } = await open("b");
    expect(collection.prepare("select count(*) from notes").pluck().get()).toBe(2);
    expect(collection.prepare("select count(*) from cards").pluck().get()).toBe(2);
    const fields = (collection.prepare("select flds from notes order by id").pluck().all() as string[]).map((f) => f.split("\x1f"));
    expect(fields[0]).toEqual(["Q1", "A1", "p.4 · the quote"]);
  });

  it("keeps the line breaks of a back that lists steps", async () => {
    seedBook(db, "b", [{ id: "1", front: "Q", back: "1. Split\n2. Check" }], dir);
    const { collection } = await open("b");
    expect((collection.prepare("select flds from notes").pluck().get() as string).split("\x1f")[1]).toBe("1. Split<br>2. Check");
  });

  it("preserves cloze syntax and makes one card per cloze number", async () => {
    seedBook(db, "b", [{ id: "1", type: "cloze", front: "The {{c1::moon}} pulls the {{c2::sea}}.", back: "tides", quote: "q" }], dir);
    const { collection } = await open("b");
    const note = collection.prepare("select flds, mid from notes").get() as { flds: string; mid: number };
    expect(note.flds.split("\x1f")[0]).toBe("The {{c1::moon}} pulls the {{c2::sea}}.");
    expect(collection.prepare("select ord from cards order by ord").pluck().all()).toEqual([0, 1]);
    const models = JSON.parse(collection.prepare("select models from col").pluck().get() as string);
    expect(models[note.mid].type).toBe(1);
    expect(models[note.mid].name).toMatch(/cloze/i);
  });

  it("numbers cloze cards by their cloze number, not by position", async () => {
    seedBook(db, "b", [{ id: "1", type: "cloze", front: "{{c1::a}} and {{c3::b}}", back: "x", quote: "q" }], dir);
    const { collection } = await open("b");
    expect(collection.prepare("select ord from cards order by ord").pluck().all()).toEqual([0, 2]);
  });

  it("gives figures with the same file name in different folders separate media files", async () => {
    mkdirSync(join(dir, "other"));
    writeFileSync(join(dir, "other", "figure-1.png"), Buffer.from([9, 9]));
    seedBook(db, "b", [
      { id: "1", front: "f", back: "b", figure: "figures/figure-1.png" },
      { id: "2", front: "g", back: "b", figure: "other/figure-1.png" },
    ], dir);
    const { files } = await open("b");
    const media = JSON.parse(new TextDecoder().decode(files.media)) as Record<string, string>;
    expect(new Set(Object.values(media)).size).toBe(2);
  });

  it("declares Basic and Cloze note types and a deck named after the book", async () => {
    seedBook(db, "b", [{ id: "1", front: "f", back: "b" }], dir);
    const { collection } = await open("b");
    const col = collection.prepare("select ver, models, decks from col").get() as { ver: number; models: string; decks: string };
    expect(col.ver).toBe(11);
    expect(Object.values(JSON.parse(col.models)).map((m) => (m as { name: string }).name).sort()).toEqual(["Book Basic", "Book Cloze"]);
    expect(Object.values(JSON.parse(col.decks)).map((d) => (d as { name: string }).name)).toContain("b");
  });

  it("ships a card's figure as numbered media and references it in the note", async () => {
    seedBook(db, "b", [{ id: "1", front: "f", back: "b", figure: "figures/figure-1.png" }], dir);
    const { files, collection } = await open("b");
    const media = JSON.parse(new TextDecoder().decode(files.media)) as Record<string, string>;
    expect(Object.keys(media)).toEqual(["0"]);
    expect(Array.from(files["0"] as Uint8Array)).toEqual([137, 80, 78, 71, 1, 2, 3]);
    const flds = (collection.prepare("select flds from notes").pluck().get() as string).split("\x1f");
    expect(flds[1]).toContain(`<img src="${media["0"]}">`);
  });

  it("escapes HTML in card text", async () => {
    seedBook(db, "b", [{ id: "1", front: "a < b & c", back: "<b>x</b>" }], dir);
    const { collection } = await open("b");
    const flds = (collection.prepare("select flds from notes").pluck().get() as string).split("\x1f");
    expect(flds.slice(0, 2)).toEqual(["a &lt; b &amp; c", "&lt;b&gt;x&lt;/b&gt;"]);
  });

  it("gives every note a unique guid and a checksum of its first field", async () => {
    seedBook(db, "b", [{ id: "1", front: "same", back: "x" }, { id: "2", front: "same2", back: "y" }], dir);
    const { collection } = await open("b");
    const rows = collection.prepare("select guid, csum from notes").all() as { guid: string; csum: number }[];
    expect(new Set(rows.map((r) => r.guid)).size).toBe(2);
    expect(rows.every((r) => Number.isInteger(r.csum))).toBe(true);
  });
});
