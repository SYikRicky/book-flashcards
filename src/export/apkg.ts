import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import Database from "better-sqlite3";
import type { Database as Db } from "better-sqlite3";
import { strToU8, zipSync } from "fflate";
import { resolveWithin } from "../books";
import { type ExportBook, type ExportCard, getExportBook } from "./rows";

const SEP = "\x1f";
const MODEL = { basic: 1_700_000_000_001, cloze: 1_700_000_000_002 } as const;

const escapeHtml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const sha1 = (text: string): string => createHash("sha1").update(text).digest("hex");
/** Stable positive id for a string (deck ids, guids) so re-exporting a book updates instead of duplicating. */
const idFrom = (text: string): number => Number.parseInt(sha1(text).slice(0, 11), 16);

function buildModel(id: number, name: string, kind: "basic" | "cloze", deckId: number) {
  const fields = kind === "basic" ? ["Front", "Back", "Source"] : ["Text", "Extra", "Source"];
  const template =
    kind === "basic"
      ? { name: "Card 1", qfmt: "{{Front}}", afmt: "{{FrontSide}}<hr id=answer>{{Back}}<br><small>{{Source}}</small>" }
      : { name: "Cloze", qfmt: "{{cloze:Text}}", afmt: "{{cloze:Text}}<br>{{Extra}}<br><small>{{Source}}</small>" };
  return {
    id, name, type: kind === "cloze" ? 1 : 0, mod: 0, usn: -1, sortf: 0, did: deckId, latexPre: "", latexPost: "", tags: [], vers: [],
    css: ".card { font-family: sans-serif; font-size: 20px; text-align: center; } .cloze { font-weight: bold; color: #2563eb; } img { max-width: 100%; }",
    flds: fields.map((n, ord) => ({ name: n, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] })),
    tmpls: [{ ...template, ord: 0, did: null, bqfmt: "", bafmt: "" }],
    req: [[0, "all", [0]]],
  };
}

/** Anki cloze card numbers (c1, c2, ...) used in the text, as 0-based template ordinals. */
const clozeOrdinals = (text: string): number[] =>
  [...new Set([...text.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1]) - 1))].sort((a, b) => a - b);

/** Anki's legacy (schema 11) collection with Basic and Cloze note types, built in memory. */
function buildCollection(book: ExportBook, mediaNameFor: (card: ExportCard) => string | undefined): Buffer {
  const db: Db = new Database(":memory:");
  const deckId = idFrom(`deck:${book.id}`);
  const now = Math.floor(Date.now() / 1000);
  db.exec(`
    create table col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null,
      dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null,
      dconf text not null, tags text not null);
    create table notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null,
      tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
    create table cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null,
      usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null,
      reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null,
      flags integer not null, data text not null);
    create table revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null,
      lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
    create table graves (usn integer not null, oid integer not null, type integer not null);
    create index ix_notes_usn on notes (usn); create index ix_cards_usn on cards (usn); create index ix_cards_nid on cards (nid);
    create index ix_cards_sched on cards (did, queue, due); create index ix_notes_csum on notes (csum);
  `);

  const deck = (id: number, name: string) => ({
    id, name, mod: now, usn: -1, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false,
    desc: "", dyn: 0, conf: 1, extendNew: 10, extendRev: 50,
  });
  db.prepare("insert into col values (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, '{}')").run(
    now, now * 1000, now * 1000,
    JSON.stringify({ nextPos: 1, estTimes: true, activeDecks: [1], sortType: "noteFld", timeLim: 0, sortBackwards: false, addToCur: true, curDeck: deckId, newBury: true, newSpread: 0, dueCounts: true, curModel: String(MODEL.basic), collapseTime: 1200 }),
    JSON.stringify({
      [MODEL.basic]: buildModel(MODEL.basic, "Book Basic", "basic", deckId),
      [MODEL.cloze]: buildModel(MODEL.cloze, "Book Cloze", "cloze", deckId),
    }),
    JSON.stringify({ 1: deck(1, "Default"), [deckId]: deck(deckId, book.title) }),
    JSON.stringify({ 1: { id: 1, name: "Default", replayq: true, lapse: { leechFails: 8, minInt: 1, delays: [10], leechAction: 0, mult: 0 }, rev: { perDay: 200, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, ease4: 1.3, bury: true, minSpace: 1 }, timer: 0, maxTaken: 60, usn: 0, new: { perDay: 20, delays: [1, 10], separate: true, ints: [1, 4, 7], initialFactor: 2500, bury: true, order: 1 }, mod: 0, autoplay: true }}),
  );

  const insertNote = db.prepare("insert into notes values (?, ?, ?, ?, -1, ?, ?, ?, ?, 0, '')");
  const insertCard = db.prepare("insert into cards values (?, ?, ?, ?, ?, -1, 0, 0, ?, 0, 2500, 0, 0, 0, 0, 0, 0, '')");
  const base = Date.now();
  db.transaction(() => {
    book.cards.forEach((card, index) => {
      const media = mediaNameFor(card);
      const extra = escapeHtml(card.back).replaceAll("\n", "<br>") + (media ? `<br><img src="${media}">` : "");
      const source = escapeHtml(`p.${card.sourcePage} · ${card.quote}`);
      const first = escapeHtml(card.front);
      const noteId = base + index;
      const tags = card.tags.length ? ` ${card.tags.map((tag) => tag.replaceAll(/\s+/g, "_")).join(" ")} ` : "";
      insertNote.run(
        noteId, sha1(`card:${card.id}`).slice(0, 10), card.type === "cloze" ? MODEL.cloze : MODEL.basic, now, tags,
        [first, extra, source].join(SEP), first, Number.parseInt(sha1(first.replaceAll(/<[^>]*>/g, "")).slice(0, 8), 16),
      );
      const ordinals = card.type === "cloze" ? clozeOrdinals(card.front) : [0];
      for (const ord of ordinals.length ? ordinals : [0]) insertCard.run(noteId * 10 + ord, noteId, deckId, ord, now, index + 1);
    });
  })();
  const bytes = db.serialize();
  db.close();
  return bytes;
}

/** A book's cards as an Anki package (`.apkg`): Basic and Cloze notes, quote and page in a Source field, figures as media. */
export function exportApkg(db: Database.Database, bookId: string): Uint8Array {
  const book = getExportBook(db, bookId);
  const files: Record<string, Uint8Array> = {};
  const media: Record<string, string> = {};
  const nameByPath = new Map<string, string>();

  const mediaNameFor = (card: ExportCard): string | undefined => {
    if (!card.figurePath) return undefined;
    const known = nameByPath.get(card.figurePath);
    if (known) return known;
    const file = resolveWithin(book.sourceDir, card.figurePath);
    if (!file) return undefined;
    let bytes: Buffer;
    try {
      bytes = readFileSync(file);
    } catch {
      return undefined;
    }
    const slot = String(nameByPath.size);
    const name = `${book.id}-${slot}-${basename(card.figurePath, extname(card.figurePath)).replaceAll(/[^\w.-]+/g, "_")}${extname(card.figurePath)}`;
    nameByPath.set(card.figurePath, name);
    media[slot] = name;
    files[slot] = bytes;
    return name;
  };

  const collection = buildCollection(book, mediaNameFor);
  return zipSync({ "collection.anki2": collection, media: strToU8(JSON.stringify(media)), ...files });
}
