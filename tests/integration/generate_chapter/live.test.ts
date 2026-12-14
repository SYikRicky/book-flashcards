import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { expect, it } from "vitest";
import { importBook } from "../../../src/books";
import { listCards } from "../../../src/cards";
import { migrate } from "../../../src/core/db";
import { ClaudeCliGenerator, generateChapter } from "../../../src/generation";

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });

// Opt-in: runs the real `claude -p` (GENERATE_LIVE=1). Never runs in CI.
it.skipIf(!process.env.GENERATE_LIVE)(
  "generates validated cards from a 2-page chapter with the real claude CLI",
  async () => {
    const dir = join(mkdtempSync(join(tmpdir(), "live-")), "tides");
    mkdirSync(dir);
    const blocks = [
      block("The moon's gravity pulls the oceans toward it, which raises a bulge of water called a tide.", 1),
      block("Twice a month the sun and moon line up, and the combined pull produces unusually large spring tides.", 1),
      block("Between those times the pulls partly cancel, so the tidal range shrinks to what sailors call neap tides.", 2),
    ];
    writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks }));
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({ title: "Tides", page_count: 2, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "live" }),
    );
    const db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
    migrate(db);
    await importBook(db, dir);

    const result = await generateChapter(db, new ClaudeCliGenerator(), "tides", 1);
    process.stderr.write(`${JSON.stringify({ result, cards: listCards(db, { bookId: "tides" }) }, null, 2)}\n`);
    expect(result.inserted).toBeGreaterThanOrEqual(1);
  },
  600_000,
);
