import { existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { backupDb, pruneBackups } from "../../../src/core/db";
import { openTestDb } from "../../helpers/seed";
import { seedBook } from "../../helpers/cards";

describe("backupDb", () => {
  it("writes a readable copy named after the date", async () => {
    const db = openTestDb();
    seedBook(db, "b", [{ id: "1", front: "keep me", back: "x" }]);
    const dir = join(mkdtempSync(join(tmpdir(), "backups-")), "nested");
    const file = await backupDb(db, dir, new Date("2026-12-14T10:00:00Z"));
    expect(file).toBe(join(dir, "2026-12-14.sqlite"));
    const copy = new Database(file, { readonly: true });
    expect(copy.prepare("select front from cards").pluck().get()).toBe("keep me");
  });

  it("overwrites the same day's backup", async () => {
    const db = openTestDb();
    const dir = mkdtempSync(join(tmpdir(), "backups-"));
    await backupDb(db, dir, new Date("2026-12-14T10:00:00Z"));
    seedBook(db, "b", [{ id: "1", front: "later", back: "x" }]);
    const file = await backupDb(db, dir, new Date("2026-12-14T18:00:00Z"));
    expect(new Database(file, { readonly: true }).prepare("select count(*) from cards").pluck().get()).toBe(1);
  });
});

describe("pruneBackups", () => {
  it("keeps the newest 14 dated backups and leaves other files alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "backups-"));
    for (let d = 1; d <= 20; d++) writeFileSync(join(dir, `2026-11-${String(d).padStart(2, "0")}.sqlite`), "x");
    writeFileSync(join(dir, "notes.txt"), "keep");
    pruneBackups(dir, 14);
    const left = readdirSync(dir).sort();
    expect(left).toHaveLength(15);
    expect(left).toContain("notes.txt");
    expect(left).toContain("2026-11-20.sqlite");
    expect(existsSync(join(dir, "2026-11-06.sqlite"))).toBe(false);
    expect(existsSync(join(dir, "2026-11-07.sqlite"))).toBe(true);
  });
});
