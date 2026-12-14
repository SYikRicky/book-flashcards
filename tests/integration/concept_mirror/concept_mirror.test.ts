import { createServer, type Server } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCard, listCards } from "../../../src/cards";
import { HindsightSink, NoopSink, syncBookConcepts } from "../../../src/concepts";
import { migrate } from "../../../src/core/db";
import { FakeGenerator, JobTable } from "../../../src/generation";
import { importExtracted, startGeneration } from "../../../src/library";

// A local HTTP server stands in for Hindsight: a real network round trip, with the documented request shape.
interface Received {
  method: string;
  url: string;
  authorization: string | undefined;
  body: { items: { content: string; document_id: string }[]; async: boolean };
}

let server: Server;
let received: Received[];
let status: number;
let url: string;
let db: Database.Database;
let jobs: JobTable;

const block = (text: string, page: number) => ({ type: "paragraph", text, page, bbox: [0, 0, 1, 1] });

beforeEach(async () => {
  received = [];
  status = 200;
  server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      received.push({ method: request.method ?? "", url: request.url ?? "", authorization: request.headers.authorization, body: JSON.parse(raw) });
      response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify({ success: status < 300 }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  migrate(db);
  jobs = new JobTable();
  const root = mkdtempSync(join(tmpdir(), "extracted-"));
  const dir = join(root, "sea-sky");
  mkdirSync(dir);
  writeFileSync(join(dir, "chapter-1.json"), JSON.stringify({ number: 1, title: "Tides", blocks: [block("The moon pulls on the sea.", 1), block("Spring tides are large.", 2)] }));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ title: "Sea", page_count: 2, chapters: [{ number: 1, file: "chapter-1.json" }], extraction_version: "v" }));
  await importExtracted(db, root, "sea-sky");
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe("concept mirror", () => {
  it("generating a chapter sends its summary once, built from the stored cards", async () => {
    const sink = new HindsightSink({ url, bank: "book-flashcards", apiKey: "k" });
    await startGeneration({ db, jobs, generator: new FakeGenerator(), sink }, "sea-sky", 1);
    await jobs.settled("sea-sky/1");
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(received[0]).toMatchObject({ method: "POST", url: "/v1/default/banks/book-flashcards/memories", authorization: "Bearer k" });
    const [item] = received[0]!.body.items;
    expect(item?.document_id).toBe("book:sea-sky/chapter:1");
    for (const card of listCards(db, { bookId: "sea-sky", chapter: 1 })) expect(item?.content).toContain(card.front);
  });

  it("re-sends under the same document id only after the cards change", async () => {
    const sink = new HindsightSink({ url, bank: "b" });
    await startGeneration({ db, jobs, generator: new FakeGenerator(), sink }, "sea-sky", 1);
    await jobs.settled("sea-sky/1");
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(await syncBookConcepts(db, sink, "sea-sky")).toEqual({ sent: 0, failed: 0, skipped: 1 });

    deleteCard(db, listCards(db, { bookId: "sea-sky" })[0]!.id);
    expect(await syncBookConcepts(db, sink, "sea-sky")).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(received.map((r) => r.body.items[0]?.document_id)).toEqual(["book:sea-sky/chapter:1", "book:sea-sky/chapter:1"]);
  });

  it("a Hindsight outage does not fail generation; the entry is retried on the next sync", async () => {
    status = 503;
    const sink = new HindsightSink({ url, bank: "b" });
    await startGeneration({ db, jobs, generator: new FakeGenerator(), sink }, "sea-sky", 1);
    await jobs.settled("sea-sky/1");
    expect(jobs.get("sea-sky/1")?.status).toBe("done");
    expect(listCards(db, { bookId: "sea-sky" }).length).toBeGreaterThan(0);
    await vi.waitFor(() =>
      expect(db.prepare("select status, last_error from concept_outbox").get()).toMatchObject({ status: "failed", last_error: expect.stringContaining("503") }),
    );

    status = 200;
    expect(await syncBookConcepts(db, sink, "sea-sky")).toEqual({ sent: 1, failed: 0, skipped: 0 });
  });

  it("with Hindsight off nothing is sent or recorded and generation works as before", async () => {
    await startGeneration({ db, jobs, generator: new FakeGenerator(), sink: new NoopSink() }, "sea-sky", 1);
    await jobs.settled("sea-sky/1");
    expect(received).toEqual([]);
    expect(db.prepare("select count(*) from concept_outbox").pluck().get()).toBe(0);
    expect(jobs.get("sea-sky/1")?.status).toBe("done");
  });
});
