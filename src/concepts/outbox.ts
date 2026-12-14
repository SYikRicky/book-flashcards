import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { listCards } from "../cards";
import { buildConceptEntry } from "./summarize";
import type { ConceptSink } from "./types";

export interface SyncResult {
  sent: number;
  failed: number;
  skipped: number;
}

interface OutboxRow {
  payload_hash: string;
  attempts: number;
  status: "pending" | "sent" | "failed";
}

const hashOf = (title: string, text: string): string => createHash("sha256").update(title).update("\0").update(text).digest("hex");

/**
 * Sends the chapter's concept entry unless the sink is off, the chapter has no cards, or the same payload
 * was already sent. A failure is recorded and retried on the next sync; this never throws.
 */
export async function syncChapterConcepts(db: Database.Database, sink: ConceptSink, bookId: string, chapterNo: number): Promise<SyncResult> {
  const skipped: SyncResult = { sent: 0, failed: 0, skipped: 1 };
  if (!sink.enabled) return skipped;
  const info = db
    .prepare("select b.title as book, c.title as chapter from chapters c join books b on b.id = c.book_id where c.book_id = ? and c.number = ?")
    .get(bookId, chapterNo) as { book: string; chapter: string } | undefined;
  const cards = listCards(db, { bookId, chapter: chapterNo });
  if (!info || cards.length === 0) return skipped;

  const entry = buildConceptEntry({ id: bookId, title: info.book }, { number: chapterNo, title: info.chapter }, cards);
  const hash = hashOf(entry.title, entry.text);
  const row = db.prepare("select payload_hash, attempts, status from concept_outbox where entry_id = ?").get(entry.id) as OutboxRow | undefined;
  if (row?.status === "sent" && row.payload_hash === hash) return skipped;

  const attempts = row && row.payload_hash === hash ? row.attempts + 1 : 1;
  try {
    await sink.retain(entry);
    record(db, entry.id, hash, "sent", null, attempts);
    return { sent: 1, failed: 0, skipped: 0 };
  } catch (error) {
    record(db, entry.id, hash, "failed", error instanceof Error ? error.message : String(error), attempts);
    console.warn(`concept sync failed for ${entry.id}: ${error instanceof Error ? error.message : error}`);
    return { sent: 0, failed: 1, skipped: 0 };
  }
}

function record(db: Database.Database, id: string, hash: string, status: "sent" | "failed", error: string | null, attempts: number): void {
  db.prepare(
    `insert into concept_outbox (entry_id, payload_hash, status, attempts, last_error) values (@id, @hash, @status, @attempts, @error)
     on conflict (entry_id) do update set payload_hash = @hash, status = @status, attempts = @attempts, last_error = @error,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run({ id, hash, status, attempts, error });
}

/** Syncs every chapter of a book that has cards; the totals add up the per-chapter results. */
export async function syncBookConcepts(db: Database.Database, sink: ConceptSink, bookId: string): Promise<SyncResult> {
  const chapters = db.prepare("select number from chapters where book_id = ? order by number").pluck().all(bookId) as number[];
  const total: SyncResult = { sent: 0, failed: 0, skipped: 0 };
  for (const number of chapters) {
    const result = await syncChapterConcepts(db, sink, bookId, number);
    total.sent += result.sent;
    total.failed += result.failed;
    total.skipped += result.skipped;
  }
  return total;
}

/** Entries of this book that are not in the mirror yet (failed or waiting). */
export function countUnsyncedConcepts(db: Database.Database, bookId: string): number {
  return db
    .prepare("select count(*) from concept_outbox where status != 'sent' and entry_id like ? escape '\\'")
    .pluck()
    .get(`book:${bookId.replaceAll(/[\\%_]/g, "\\$&")}/chapter:%`) as number;
}
