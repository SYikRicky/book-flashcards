# Hindsight mirror (optional, write-only)

Concepts live in Hindsight, cards and schedules live here (D14). The app only **writes** a short summary per
chapter; it never reads anything back, and nothing in `src/scheduling/` or `src/review/` may import `src/concepts/`
(tested). Off by default: without `HINDSIGHT_URL` the app uses `NoopSink` and nothing is queued. Research notes with
every claim and source: [docs/research/hindsight-retain.md](research/hindsight-retain.md).

```text
cards kept ─► buildConceptEntry ─► concept_outbox (hash) ─► HindsightSink ─POST─► {HINDSIGHT_URL}/v1/default/banks/{bank}/memories
 (generate / leave scan / "Sync concepts")          └ failure: status failed, retried next sync, never shown as an error
```

- **Endpoint:** `POST /v1/default/banks/{bank_id}/memories`, body `{items:[{content, context, document_id, metadata}], async}`.
  We send `async: true` (queued, answers at once; a sync retain waits for Hindsight's LLM extraction).
  Source: OpenAPI https://raw.githubusercontent.com/vectorize-io/hindsight/main/hindsight-docs/static/openapi.json
- **Idempotent:** same `document_id` in a bank replaces the earlier document and its memories. We use
  `book:<slug>/chapter:<n>`. Source: `hindsight-docs/docs/developer/api/retain.mdx` in the same repo.
- **Bank:** created on first write, no setup (`api/memory-banks.mdx`). Name: `HINDSIGHT_BANK`, default `book-flashcards`.
- **Auth:** a self-hosted instance needs no key unless its tenant extension is enabled; then set `HINDSIGHT_API_KEY`
  and we send `Authorization: Bearer <key>` (`extensions.md`). Hindsight Cloud (`https://api.hindsight.ai`) needs an
  account key and is usage-based (README https://github.com/vectorize-io/hindsight); we do not require it.
- **Run locally** (README): `docker run -p 8888:8888 -p 9999:9999 -e HINDSIGHT_API_LLM_API_KEY=... -v hindsight-data:/home/hindsight/.pg0 images.hindsight.ai/hindsight:latest`.
  Its default LLM provider (openai) needs a key to extract facts. Without a key use `HINDSIGHT_API_LLM_PROVIDER=ollama`
  or `none` (stores chunks only; no key; `configuration.mdx`). Health: `GET /health`. Then `HINDSIGHT_URL=http://127.0.0.1:8888 pnpm dev` (`HINDSIGHT_API_KEY`, `HINDSIGHT_BANK` optional).
- **What is sent:** the title `Book — Chapter n: Title` and one line per kept card: `front → back (p.N: "quote")`.
  Built from the stored cards only (no model call); deleted cards disappear on the next sync (a chapter with no cards is not sent, so its last entry stays). Re-sent only when the text changes.
- **When:** after a chapter is generated, when you leave its scan screen, and with **Sync concepts** on the book page
  (shown only when Hindsight is on; it shows how many entries are waiting or failed).
- **Verified:** unit tests with a stubbed `fetch`, and an integration test against a local HTTP stand-in that checks
  the request shape. A real Hindsight instance was **not** run.
