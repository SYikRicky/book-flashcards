import type Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { type ConceptEntry, type ConceptSink, countUnsyncedConcepts, NoopSink, syncBookConcepts, syncChapterConcepts } from "../../../src/concepts";
import { openTestDb, seedCards } from "../../helpers/seed";

class FakeSink implements ConceptSink {
  readonly enabled = true;
  sent: ConceptEntry[] = [];
  failWith: string | null = null;
  async retain(entry: ConceptEntry): Promise<void> {
    if (this.failWith) throw new Error(this.failWith);
    this.sent.push(entry);
  }
}

let db: Database.Database;
beforeEach(() => {
  db = openTestDb();
  seedCards(db, { bookId: "book", chapters: 2, perChapter: 3 });
});
const rows = () => db.prepare("select entry_id, status, attempts, last_error from concept_outbox order by entry_id").all();

describe("syncChapterConcepts", () => {
  it("sends the chapter's entry once and records it as sent", async () => {
    const sink = new FakeSink();
    const result = await syncChapterConcepts(db, sink, "book", 1);
    expect(result).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(sink.sent.map((entry) => entry.id)).toEqual(["book:book/chapter:1"]);
    expect(rows()).toEqual([{ entry_id: "book:book/chapter:1", status: "sent", attempts: 1, last_error: null }]);
  });

  it("skips a chapter whose payload has not changed", async () => {
    const sink = new FakeSink();
    await syncChapterConcepts(db, sink, "book", 1);
    expect(await syncChapterConcepts(db, sink, "book", 1)).toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(sink.sent).toHaveLength(1);
  });

  it("sends again, under the same id, when a card is deleted", async () => {
    const sink = new FakeSink();
    await syncChapterConcepts(db, sink, "book", 1);
    db.prepare("delete from cards where id = 'book-c1-001'").run();
    await syncChapterConcepts(db, sink, "book", 1);
    expect(sink.sent.map((entry) => entry.id)).toEqual(["book:book/chapter:1", "book:book/chapter:1"]);
    expect(sink.sent[1]?.text).not.toContain("book-c1-001");
  });

  it("keeps a failure in the outbox, never throws, and retries on the next sync", async () => {
    const sink = new FakeSink();
    sink.failWith = "connection refused";
    expect(await syncChapterConcepts(db, sink, "book", 1)).toEqual({ sent: 0, failed: 1, skipped: 0 });
    expect(rows()).toEqual([{ entry_id: "book:book/chapter:1", status: "failed", attempts: 1, last_error: "connection refused" }]);
    expect(countUnsyncedConcepts(db, "book")).toBe(1);

    sink.failWith = null;
    expect(await syncChapterConcepts(db, sink, "book", 1)).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(rows()).toEqual([{ entry_id: "book:book/chapter:1", status: "sent", attempts: 2, last_error: null }]);
    expect(countUnsyncedConcepts(db, "book")).toBe(0);
  });

  it("queues the entry as pending while it is being sent", async () => {
    let statusDuringSend: unknown;
    const sink: ConceptSink = {
      enabled: true,
      retain: async () => {
        statusDuringSend = db.prepare("select status from concept_outbox").pluck().get();
      },
    };
    await syncChapterConcepts(db, sink, "book", 1);
    expect(statusDuringSend).toBe("pending");
  });

  it("runs overlapping syncs of one chapter in turn, so the newest cards are sent last", async () => {
    const texts: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const sink: ConceptSink = {
      enabled: true,
      retain: async (entry) => {
        texts.push(entry.text);
        if (texts.length === 1) await gate;
      },
    };
    const first = syncChapterConcepts(db, sink, "book", 1);
    await Promise.resolve();
    db.prepare("delete from cards where id = 'book-c1-001'").run();
    const second = syncChapterConcepts(db, sink, "book", 1);
    release();
    await Promise.all([first, second]);
    expect(texts).toHaveLength(2);
    expect(texts[1]).not.toContain("book-c1-001");
    expect(db.prepare("select status from concept_outbox").pluck().get()).toBe("sent");
  });

  it("never throws, even if the database fails", async () => {
    db.exec("drop table concept_outbox");
    await expect(syncChapterConcepts(db, new FakeSink(), "book", 1)).resolves.toEqual({ sent: 0, failed: 1, skipped: 0 });
  });

  it("does nothing for a chapter without cards", async () => {
    db.prepare("delete from cards where chapter = 2").run();
    const sink = new FakeSink();
    expect(await syncChapterConcepts(db, sink, "book", 2)).toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(rows()).toEqual([]);
  });

  it("with the no-op sink writes nothing at all", async () => {
    expect(await syncChapterConcepts(db, new NoopSink(), "book", 1)).toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(rows()).toEqual([]);
  });

  it("does not touch cards or review data", async () => {
    const before = db.prepare("select count(*) from cards").pluck().get();
    await syncChapterConcepts(db, new FakeSink(), "book", 1);
    expect(db.prepare("select count(*) from cards").pluck().get()).toBe(before);
    expect(db.prepare("select count(*) from review_state").pluck().get()).toBe(0);
  });
});

describe("syncBookConcepts", () => {
  it("syncs every chapter that has cards and reports the totals", async () => {
    const sink = new FakeSink();
    expect(await syncBookConcepts(db, sink, "book")).toEqual({ sent: 2, failed: 0, skipped: 0 });
    expect(await syncBookConcepts(db, sink, "book")).toEqual({ sent: 0, failed: 0, skipped: 2 });
  });
});
