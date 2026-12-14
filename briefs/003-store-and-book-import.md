# Brief 003 — SQLite store + book import

**Goal.** Persist books, chapters and validated cards in one additive-migration SQLite file, and import an extractor output directory (`data/extracted/<slug>/`) into it.

> Environment: pnpm lives at `~/.local/bin` (installed in brief 002); `pnpm install` once in a fresh worktree.

## Read first
`DECISIONS.md` (D3, D8, D13, D15, D25–D27), `docs/cards.md`, `docs/extraction.md`, `AGENTIC.md` ("Migrations are additive").

## Deliverables
1. `src/core/db/`: open the DB (path from `FLASHCARDS_DB`, default `data/flashcards.sqlite`), a migration runner (numbered `.sql` files, `schema_migrations` table, each applied once in a transaction, never edited after merge). Initial migration: `books`, `chapters`, `cards`, `chapter_status` (`not_read | read | generated`).
2. `src/books/`: `importBook(db, extractedDir)` reads `manifest.json` + `chapter-*.json`, upserts the book by slug and chapters by (book, number). Re-import is idempotent and never deletes cards. Chapter JSON is stored on disk, not in the DB; the DB keeps its path + title + page range.
   - `listBooks(db)`, `listChapters(db, bookId)`, `getChapter(db, bookId, number)` (returns parsed chapter via `loadChapter`).
3. `src/cards/store`: `insertCard(db, newCard)` runs `validateCard` against the chapter and refuses invalid cards with the reasons (nothing written); `listCards(db, {bookId, chapter?})`, `deleteCard(db, id)`.
4. CLI `pnpm import-book <extractedDir>` printing a one-line summary.
5. `docs/storage.md` (≤20 lines).

## Seams: tests first
- `tests/unit/core/`: migrations apply in order, are idempotent, and a second run is a no-op (in-memory SQLite).
- `tests/integration/import_book/`: build a tiny extracted dir in a temp folder (inline JSON, original text), import twice → one book, N chapters; insert valid card OK; invalid card rejected with reasons and row count unchanged; delete card; a migration added later does not drop existing rows (simulate with a second migration).
- Additionally one test that runs the real extractor on `tools/extract/tests/fixtures/sample.pdf` and imports the result (skip with a clear message if Docling models are unavailable, but it must run in CI if it can).

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` and the Python job green in CI; DB file path is under gitignored `data/`; no real book text anywhere in git.

## Allowed packages
`better-sqlite3` (+ `@types/better-sqlite3`). If it fails to build on Node 22 (CI) or the local Node, use built-in `node:sqlite` instead and say so in the PR. Nothing else.

## Out of scope
FSRS/scheduling columns beyond a nullable placeholder (brief 004 adds them via migration), LLM, UI, PWA, export, Hindsight.
