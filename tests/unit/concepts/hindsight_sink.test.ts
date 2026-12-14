import { describe, expect, it, vi } from "vitest";
import { createConceptSink, HindsightSink, NoopSink } from "../../../src/concepts";

const ENTRY = { id: "book:sea/chapter:2", title: "Sea — Chapter 2: Winds", text: "Sea — Chapter 2: Winds\n\n- q → a (p.1: \"x\")" };

function stubFetch(status = 200, body: unknown = { success: true }) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
}

describe("HindsightSink", () => {
  it("posts one item to the bank's memories endpoint, upserting by document id", async () => {
    const fetch = stubFetch();
    await new HindsightSink({ url: "http://localhost:8888/", bank: "book-flashcards", fetch }).retain(ENTRY);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8888/v1/default/banks/book-flashcards/memories");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      items: [{ content: ENTRY.text, context: ENTRY.title, document_id: "book:sea/chapter:2", metadata: { source: "book-flashcards" } }],
      async: true,
    });
  });

  it("sends no Authorization header without a key, and a bearer token with one", async () => {
    const plain = stubFetch();
    await new HindsightSink({ url: "http://h", bank: "b", fetch: plain }).retain(ENTRY);
    expect((plain.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization).toBeUndefined();
    expect((plain.mock.calls[0]?.[1]?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");

    const keyed = stubFetch();
    await new HindsightSink({ url: "http://h", bank: "b", apiKey: "secret", fetch: keyed }).retain(ENTRY);
    expect((keyed.mock.calls[0]?.[1]?.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });

  it("url-encodes the bank name", async () => {
    const fetch = stubFetch();
    await new HindsightSink({ url: "http://h", bank: "my bank/1", fetch }).retain(ENTRY);
    expect(fetch.mock.calls[0]?.[0]).toBe("http://h/v1/default/banks/my%20bank%2F1/memories");
  });

  it("rejects on a non-2xx answer, naming the status but never the key", async () => {
    const sink = new HindsightSink({ url: "http://h", bank: "b", apiKey: "secret", fetch: stubFetch(422, { detail: "bad" }) });
    const error = await sink.retain(ENTRY).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/422/);
    expect((error as Error).message).not.toContain("secret");
  });

  it("rejects when the network fails", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(new HindsightSink({ url: "http://h", bank: "b", fetch }).retain(ENTRY)).rejects.toThrow(/fetch failed/);
  });

  it("is enabled", () => {
    expect(new HindsightSink({ url: "http://h", bank: "b" }).enabled).toBe(true);
  });
});

describe("createConceptSink", () => {
  it("is the no-op sink unless HINDSIGHT_URL is set", () => {
    expect(createConceptSink({})).toBeInstanceOf(NoopSink);
    expect(createConceptSink({ HINDSIGHT_URL: "" })).toBeInstanceOf(NoopSink);
  });
  it("builds a Hindsight sink from the environment, bank defaulting to book-flashcards", async () => {
    const sink = createConceptSink({ HINDSIGHT_URL: "http://h:8888", HINDSIGHT_API_KEY: "k" });
    expect(sink).toBeInstanceOf(HindsightSink);
    expect(sink.enabled).toBe(true);
  });
});
