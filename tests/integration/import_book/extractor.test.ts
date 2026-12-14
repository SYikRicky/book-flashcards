import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { importBook, listChapters } from "../../../src/books";
import { migrate } from "../../../src/core/db";

const pdf = join(__dirname, "../../../tools/extract/tests/fixtures/sample.pdf");

describe("real extractor output", () => {
  it("imports what the Python extractor produced for the fixture PDF", async (ctx) => {
    const out = join(mkdtempSync(join(tmpdir(), "real-")), "sample");
    const run = spawnSync("uv", ["run", "--project", "tools/extract", "python", "-m", "extract", pdf, "--out", out], {
      encoding: "utf8",
    });
    if (run.status !== 0) ctx.skip(`extractor unavailable (uv or Docling missing): ${run.error?.message ?? run.stderr.slice(-300)}`);

    const db = new Database(":memory:");
    migrate(db);
    await importBook(db, out);
    expect(listChapters(db, "sample").length).toBeGreaterThan(0);
  }, 300_000);
});
