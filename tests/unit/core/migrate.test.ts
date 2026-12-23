import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { migrate } from "../../../src/core/db";

const tables = (db: Database.Database) =>
  db
    .prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name")
    .pluck()
    .all();

const migrationsDir = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "migrations-"));
  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, name), sql);
  return dir;
};

describe("migrate", () => {
  it("creates the schema", () => {
    const db = new Database(":memory:");
    migrate(db);
    expect(tables(db)).toEqual(["books", "cards", "chapter_review", "chapter_status", "chapters", "concept_outbox", "processed_figures", "review_log", "review_state", "schema_migrations", "settings"]);
  });

  it("is a no-op the second time", () => {
    const db = new Database(":memory:");
    migrate(db);
    const first = db.prepare("select * from schema_migrations").all();
    expect(migrate(db)).toEqual([]);
    expect(db.prepare("select * from schema_migrations").all()).toEqual(first);
  });

  it("applies files in numeric order, once each", () => {
    const db = new Database(":memory:");
    const dir = migrationsDir({
      "002_b.sql": "create table b (x); insert into b values ((select count(*) from a));",
      "001_a.sql": "create table a (x); insert into a values (1);",
    });
    expect(migrate(db, dir)).toEqual(["001_a.sql", "002_b.sql"]);
    expect(db.prepare("select x from b").pluck().get()).toBe(1);
  });

  it("rolls back a failing migration and keeps earlier ones", () => {
    const db = new Database(":memory:");
    const dir = migrationsDir({
      "001_a.sql": "create table a (x);",
      "002_bad.sql": "create table c (x); insert into missing values (1);",
    });
    expect(() => migrate(db, dir)).toThrow();
    expect(tables(db)).toEqual(["a", "schema_migrations"]);
  });
});
