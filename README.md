# book-flashcards

A spaced-repetition reading companion. Point it at a book you are reading, say which
chapter you finished, and it turns that chapter into verified flashcards you review on your
phone — Anki-style scheduling, with every card tied back to the page and the sentence it
came from.

Single-user and local-first: the code is public, the books and cards are not.

## Why

Reading without retrieval does not stick. This project exists so that one book becomes a
small, daily habit instead of a finished PDF.

## How it works (v1)

```
PDF ──Docling──► chapter JSON (text blocks, figures, captions, page anchors)
                        │
                you: "讀完 Ch.3"
                        ▼
              card generation (LLM, cited)
                        │
                 quotes + page must exist ──reject if not──►
                        ▼
              review on phone (PWA) ── FSRS scheduling
                        ▼
        concepts also written to Hindsight (semantic KB, not the schedule)
```

- **Cards and scheduling live in this app** (SQLite). Hindsight is only the concept
  knowledge base: semantic search, cross-book synthesis, “what did I learn about X”.
- **Every card carries** `source_page` and `quote`. A card without both is rejected at
  insert time — that is the anti-hallucination gate.
- **Export**: any deck can be exported to Anki (`.apkg`) or CSV.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- SQLite (better-sqlite3) — one file, easy backup
- Extraction CLI in Python (Docling) under `tools/extract/`
- `ts-fsrs` for scheduling, `py-fsrs` only if a batch re-optimiser is ever needed

## Status

The v1 loop works end to end: extract a PDF, import it, generate cited cards per chapter, scan
and delete bad ones, then review each day with FSRS (daily limits, progress, streak), also
offline as an installable app. Decks export to CSV and Anki (`.apkg`). Run it always-on: [docs/run.md](docs/run.md).
An optional write-only Hindsight mirror of chapter concepts is available ([docs/hindsight.md](docs/hindsight.md)). Decisions are fixed in
[DECISIONS.md](DECISIONS.md); the working agreement is in [AGENTIC.md](AGENTIC.md).

## Layout

```
app/            Next.js routes (thin; see D27)
src/            feature folders: cards, books, generation, scheduling, review, core
tools/extract/  Docling pipeline (PDF → chapter JSON)
briefs/         task briefs handed to the coding agent
data/           gitignored: books, extracted JSON, SQLite db
```

## Local run

```bash
pnpm install
uv sync --all-packages
uv run python -m extract <book.pdf> --out data/extracted/<slug>/   # once per book
pnpm dev          # http://127.0.0.1:3000 ; HOST=0.0.0.0 pnpm dev to reach it over the tailnet
```

Open the page, **Import** the book, press **I finished this → Generate** on a chapter (uses your
logged-in `claude` CLI, no API key), scan the cards and delete bad ones, then press **Start review**
on the home page each day (Space reveals, 1-4 grade). See [docs/review.md](docs/review.md).

Checks: `pnpm typecheck && pnpm lint && pnpm test`; browser flow: `pnpm exec playwright install chromium && pnpm e2e`.
Env: `HINDSIGHT_URL` (off unless set), `FLASHCARDS_DB` (default `data/flashcards.sqlite`), `EXTRACTED_DIR` (default `data/extracted`),
`GENERATOR=fake` for a deterministic stand-in for Claude, `CLAUDE_MODEL` to pick a model.

## Licence

MIT for the code. Book text, extracted content and generated cards stay on the owner's
machine and are not covered by that licence.
