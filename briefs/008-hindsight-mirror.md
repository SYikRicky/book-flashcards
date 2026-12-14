# Brief 008 — Hindsight concept mirror (write-only, optional)

**Goal.** After a chapter's cards are kept, the app writes a short concept summary per chapter to a Hindsight bank so the owner can later ask "what did I learn about X" — without Hindsight ever influencing cards or scheduling (D14).

## Read first
`DECISIONS.md` D14, D38; `docs/generation.md`, `docs/storage.md`.

## Deliverables
1. **Research first, in the PR**: read Hindsight's current primary docs (use the `research` skill; vectorize-io/hindsight on GitHub + its docs site) and write `docs/hindsight.md` (≤30 lines): the retain endpoint/SDK call, bank concept, auth model, how to run it locally (docker or hosted), what we send. Cite URLs. If the integration needs a paid plan, an API key you do not have, or anything beyond a local unauthenticated instance: **stop, implement against the interface and fake only, and tell me** — I will take it to the owner.
2. `src/concepts/`: `ConceptSink` interface `{retain(entry): Promise<void>}`; `HindsightSink` (HTTP via `fetch`, base URL `HINDSIGHT_URL`, optional `HINDSIGHT_API_KEY`, bank name `HINDSIGHT_BANK` default `book-flashcards`); `NoopSink` used when `HINDSIGHT_URL` is unset (the default — the app must run fully without Hindsight).
3. `src/concepts/summarize.ts`: `buildConceptEntry(book, chapter, cards)`: pure, deterministic text built **from the kept cards only** (no extra LLM call): title, chapter, one line per card (front → back), each with `p.N` and the quote. Entry carries a stable id `book:slug/chapter:n` so re-sending replaces, not duplicates.
4. `src/concepts/outbox.ts`: additive migration `concept_outbox` (entry id, payload hash, status, attempts, last_error). `syncChapterConcepts(db, sink, bookId, chapterNo)` enqueues and flushes; failure never blocks or fails anything user-facing (log + retry on next sync). Trigger: after generation completes and after the owner leaves the scan screen / on a "Sync concepts" button on the chapters page (shows pending/failed count). Re-sync only when the payload hash changed.
5. Hard rule tests: nothing under `src/scheduling/` or `src/review/` imports `src/concepts/` (add an import-boundary test).

## Seams: tests first
- `buildConceptEntry` pure cases (stable id, ordering, Chinese text, deleted cards absent).
- Outbox with fake sink: success, failure keeps pending and retries, unchanged hash skipped, changed hash resent, Noop sink marks nothing.
- `HindsightSink` with a stubbed `fetch`: request shape, auth header only when key set, non-2xx → error.
- Boundary test above.

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` + CI green; `docs/hindsight.md` cites sources; if a local Hindsight instance is runnable without credentials, one real round trip pasted in the PR; otherwise state plainly that only the fake was exercised.

## Allowed packages
None.

## Out of scope
Reading anything back from Hindsight, search UI, cross-book synthesis, using Hindsight for scheduling or card generation, a Hindsight deployment.
