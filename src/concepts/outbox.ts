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

// Syncs of the same entry run one after another, each re-reading the cards, so the last one always carries the newest text.
const queues = new Map<string, Promise<unknown>>();
function inTurn<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => undefined);
  queues.set(key, tail);
  void tail.then(() => queues.get(key) === tail && queues.delete(key));
  return run;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Sends the chapter's concept entry unless the sink is off, the chapter has no cards, or the same payload
 * was already sent. The entry is queued as `pending` first; a failure is recorded as `failed` and retried on
 * the next sync. This never throws: the mirror must not break anything the owner sees.
 */
export function syncChapterConcepts(db: Database.Database, sink: ConceptSink, bookId: string, chapterNo: number): Promise<SyncResult> {
  if (!sink.enabled) return Promise.resolve(SKIPPED);
  return inTurn(`${bookId}/${chapterNo}`, async () => {
    try {
      return await syncNow(db, sink, bookId, chapterNo);
    } catch (error) {
      console.warn(`concept sync failed for ${bookId}/${chapterNo}: ${messageOf(error)}`);
      return { sent: 0, failed: 1, skipped: 0 };
    }
  });
}

const SKIPPED: SyncResult = { sent: 0, failed: 0, skipped: 1 };

async function syncNow(db: Database.Database, sink: ConceptSink, bookId: string, chapterNo: number): Promise<SyncResult> {
  const info = db
    .prepare("select b.title as book, c.title as chapter from chapters c join books b on b.id = c.book_id where c.book_id = ? and c.number = ?")
    .get(bookId, chapterNo) as { book: string; chapter: string } | undefined;
  const cards = listCards(db, { bookId, chapter: chapterNo });
  if (!info || cards.length === 0) return SKIPPED;

  const entry = buildConceptEntry({ id: bookId, title: info.book }, { number: chapterNo, title: info.chapter }, cards);
  const hash = hashOf(entry.title, entry.text);
  const row = db.prepare("select payload_hash, attempts, status from concept_outbox where entry_id = ?").get(entry.id) as OutboxRow | undefined;
  if (row?.status === "sent" && row.payload_hash === hash) return SKIPPED;

  const attempts = row && row.payload_hash === hash ? row.attempts + 1 : 1;
  record(db, { id: entry.id, hash, status: "pending", attempts, error: null });
  try {
    await sink.retain(entry);
    record(db, { id: entry.id, hash, status: "sent", attempts, error: null });
    return { sent: 1, failed: 0, skipped: 0 };
  } catch (error) {
    record(db, { id: entry.id, hash, status: "failed", attempts, error: messageOf(error) });
    console.warn(`concept sync failed for ${entry.id}: ${messageOf(error)}`);
    return { sent: 0, failed: 1, skipped: 0 };
  }
}

function record(db: Database.Database, row: { id: string; hash: string; status: "pending" | "sent" | "failed"; attempts: number; error: string | null }): void {
  db.prepare(
    `insert into concept_outbox (entry_id, payload_hash, status, attempts, last_error) values (@id, @hash, @status, @attempts, @error)
     on conflict (entry_id) do update set payload_hash = @hash, status = @status, attempts = @attempts, last_error = @error,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).run(row);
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
