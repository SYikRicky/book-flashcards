import type Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { exportCsv } from "../../../src/export";
import { seedBook } from "../../helpers/cards";
import { openTestDb } from "../../helpers/seed";

let db: Database.Database;
beforeEach(() => {
  db = openTestDb();
});

const BOM = "﻿";

describe("exportCsv", () => {
  it("starts with a UTF-8 BOM and the exact header", () => {
    seedBook(db, "b", []);
    expect(exportCsv(db, "b")).toBe(`${BOM}front,back,tags,source_page,quote\r\n`);
  });

  it("writes one CRLF-terminated row per card, in chapter then creation order", () => {
    seedBook(db, "b", [
      { id: "2", chapter: 2, front: "f2", back: "b2", page: 5, quote: "q2" },
      { id: "1", chapter: 1, front: "f1", back: "b1", tags: ["tides", "moon"], page: 3, quote: "q1" },
    ]);
    expect(exportCsv(db, "b")).toBe(`${BOM}front,back,tags,source_page,quote\r\nf1,b1,tides moon,3,q1\r\nf2,b2,,5,q2\r\n`);
  });

  it("quotes fields with commas, double quotes and newlines (RFC 4180)", () => {
    seedBook(db, "b", [{ id: "1", front: 'He said "hi", twice', back: "line one\nline two", quote: "a,b" }]);
    expect(exportCsv(db, "b")).toContain('"He said ""hi"", twice","line one\nline two",,1,"a,b"\r\n');
  });

  it("keeps Chinese text and cloze syntax verbatim", () => {
    seedBook(db, "b", [{ id: "1", type: "cloze", front: "月球嘅{{c1::引力}}拉動海水，形成潮汐。", back: "引力", quote: "The moon's gravity" }]);
    expect(exportCsv(db, "b")).toContain("月球嘅{{c1::引力}}拉動海水，形成潮汐。,引力,,1,The moon's gravity\r\n");
  });

  it("exports only the requested book", () => {
    seedBook(db, "b", [{ id: "1", front: "mine", back: "x" }]);
    seedBook(db, "other", [{ id: "2", front: "theirs", back: "x" }]);
    expect(exportCsv(db, "b")).toContain("mine");
    expect(exportCsv(db, "b")).not.toContain("theirs");
  });
});
