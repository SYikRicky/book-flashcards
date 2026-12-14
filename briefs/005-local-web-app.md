# Brief 005 — Local web app: import, read, generate, scan

**Goal.** The owner runs `pnpm dev` (or `pnpm start`), opens a page, imports an already-extracted book, marks a chapter finished, generates its cards and scans/deletes them — the first usable slice of the product.

## Read first
`DECISIONS.md` D5, D7, D13, D20, D27, D28, D32; `docs/storage.md`, `docs/generation.md`.

## Deliverables
Next.js App Router pages as thin routes over `src/` modules (feature code in `src/<feature>/`, shared UI in `src/core/components/`):
1. `/` **Library**: books (title, chapters, cards count) + "Import" section listing directories under `data/extracted/` not yet imported, one button each (Server Action → `importBook`). Empty state explains `uv run python -m extract <pdf> --out data/extracted/<slug>/`.
2. `/books/[slug]` **Chapters**: each chapter row shows status (`not read | generated`), card count and a **"I finished this" → Generate** button. While generating, the row shows progress (windows done / total) by polling a job-status route handler (D32: in-memory job table in `src/generation/jobs.ts`; one job per chapter; a second click while running returns the same job).
3. `/books/[slug]/chapters/[n]` **Scan**: all cards of the chapter, mobile-first, each showing front, back, cloze rendered with deletions highlighted, `quote` and `p.<source_page>`, figure thumbnail if `figure_path`. Delete per card (confirm-free with a 5-second "undo" toast). Header: "n cards · ~3 min to scan".
4. A figure route handler serving files only from within the extracted dir (reject path traversal).
5. Dark/light via Tailwind, readable at 390 px width. No auth (D2); bind to `127.0.0.1` unless `HOST` set (D32). Update README "Local run" to match reality.
6. Playwright E2E in `e2e/` (frontend-owned, per standing rules): seed a temp DB + the tiny extracted fixture, fake generator selected by `GENERATOR=fake` env → import → generate → scan → delete → count updates. Screenshot at 390 px and desktop attached to the PR; be picky about pixels (spacing, overflow, tap targets ≥ 44 px) and fix what looks off.

**Regeneration note (D35):** re-running generation adds new cards when the model words fronts differently (live smoke: 7, then 5 more). In the UI, once a chapter is `generated` the button reads "Generate more" with a one-line hint that it may add near-duplicates, which the scan screen lets the owner delete.

## Seams: tests first
- Unit (`tests/unit/web/` or the feature folder): job table (dedupes, progress, failure state), path-traversal guard, cloze renderer (pure).
- Integration: Server Action functions called directly against in-memory DB (import → generate with fake → delete).
- E2E as above, run in CI only if cheap (Chromium install < 2 min); otherwise a documented local command and the PR carries the run output.

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` green and CI green; E2E run output + screenshots in the PR; do a real run: extract the sample fixture with the CLI, `pnpm dev`, import via the page, generate with the real `claude -p` once, scan, and paste what you saw.

## Allowed packages
`@playwright/test`. Nothing else without a PR note (no UI kits, no state libraries).

## Out of scope
Review/grading, FSRS, progress bar, PWA/manifest/service worker, export, Hindsight, PDF upload through the browser (extraction stays a CLI step), auth, editing cards.
