import { NoopSink } from "./noopSink";
import type { ConceptEntry, ConceptSink } from "./types";

export interface HindsightOptions {
  /** Base URL of the Hindsight API, e.g. `http://localhost:8888`. */
  url: string;
  bank: string;
  /** Sent as `Authorization: Bearer` only when set (a local instance needs none). */
  apiKey?: string | undefined;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Writes concept entries to a Hindsight bank over its REST API (docs/hindsight.md). Write-only (D14). */
export class HindsightSink implements ConceptSink {
  readonly enabled = true;
  private readonly endpoint: string;
  private readonly headers: Record<string, string>;
  private readonly send: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: HindsightOptions) {
    this.endpoint = `${options.url.replace(/\/+$/, "")}/v1/default/banks/${encodeURIComponent(options.bank)}/memories`;
    this.headers = { "Content-Type": "application/json", ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}) };
    this.send = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 30_000;
  }

  /** Retains the entry under its stable id as `document_id`, so Hindsight replaces the earlier version instead of duplicating it. */
  async retain(entry: ConceptEntry): Promise<void> {
    const response = await this.send(this.endpoint, {
      method: "POST",
      headers: this.headers,
      // async: Hindsight queues the extraction and answers at once, so a slow model never holds up generation.
      body: JSON.stringify({
        items: [{ content: entry.text, context: entry.title, document_id: entry.id, metadata: { source: "book-flashcards" } }],
        async: true,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error(`Hindsight answered ${response.status} ${response.statusText}`.trim());
  }
}

/** The sink for this environment: Hindsight when `HINDSIGHT_URL` is set, otherwise nothing (the default). */
export function createConceptSink(env: Record<string, string | undefined>): ConceptSink {
  return env.HINDSIGHT_URL ? new HindsightSink({ url: env.HINDSIGHT_URL, bank: env.HINDSIGHT_BANK || "book-flashcards", apiKey: env.HINDSIGHT_API_KEY || undefined }) : new NoopSink();
}
