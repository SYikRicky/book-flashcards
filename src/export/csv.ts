import type Database from "better-sqlite3";
import { getExportBook } from "./rows";

const BOM = "﻿";
const HEADER = ["front", "back", "tags", "source_page", "quote"];

/** RFC 4180: quote a field that holds a comma, a double quote or a line break. */
const field = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** A book's cards as CSV (UTF-8 with BOM, CRLF rows): front, back, tags, source_page, quote. */
export function exportCsv(db: Database.Database, bookId: string): string {
  const rows = getExportBook(db, bookId).cards.map((card) => [card.front, card.back, card.tags.join(" "), card.sourcePage, card.quote]);
  return BOM + [HEADER, ...rows].map((row) => row.map(field).join(",") + "\r\n").join("");
}
