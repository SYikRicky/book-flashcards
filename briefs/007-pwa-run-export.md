# Brief 007 — PWA, always-on run on the Mac mini, export

**Goal.** The owner installs the app on his phone from the tailnet, reviews offline, and can export any book's deck to CSV and `.apkg` — the last pieces of D18 apart from the real book.

## Read first
`DECISIONS.md` D13, D15, D20, D32, D36; `docs/review.md`, `docs/storage.md`.

## Deliverables
1. **PWA**: `manifest.webmanifest` (name, icons 192/512/maskable generated from a simple original SVG, `display: standalone`, theme colour), service worker (hand-written, no plugin) that caches the app shell and the **today's-queue payload**; `/review` works offline: queue + figures for today are prefetched on load, grades are stored in IndexedDB and flushed to `submitReview` when back online (idempotent by `(cardId, clientReviewId)` — add the column via additive migration). Offline banner + "n reviews waiting to sync" chip. Never cache `/api` mutations.
2. **Run mode**: `pnpm build && pnpm start` binds `127.0.0.1` by default, `HOST=0.0.0.0` (or the tailnet IP) opts in (D32). `scripts/launchd/com.bookflashcards.plist.template` + `docs/run.md` (≤30 lines): install as a launchd agent on the mini, log location, backup = copy `data/flashcards.sqlite` (add `pnpm backup` that uses SQLite's online backup API into `data/backups/YYYY-MM-DD.sqlite`, keeps the last 14). Tailscale serve instructions (HTTPS is required for the service worker on the phone; document `tailscale serve --bg 3000`). Do not run any `tailscale` or `launchctl` command yourself.
3. **Export**: `src/export/`: `exportCsv(db, bookId)` columns exactly `front, back, tags, source_page, quote` (RFC 4180 quoting, UTF-8 with BOM); `exportApkg(db, bookId)` writes a valid Anki package (Basic + Cloze note types, quote and page in an extra field, figures as media). Routes `/books/[slug]/export.csv` and `.apkg`, plus buttons on the chapters page. Build `.apkg` yourself (zip + SQLite collection) following Anki's documented schema; verify it by re-opening the collection with `better-sqlite3` in a test and, if available locally, importing into Anki once and noting the result in the PR.
4. **Carry-over from 006 (D37)**: a card graded Again (still in a learning step, due within the same day) must reappear at the end of the *current* review pass, not only after a reload. Pure queue logic in `src/review/`, unit-tested first; the offline client must follow the same rule.
5. Fix any UI defects you notice on the way (pixel-picky, 390 px).

## Seams: tests first
- `tests/unit/export/`: CSV quoting (commas, quotes, newlines, Chinese), BOM, header; `.apkg` structure (zip contains `collection.anki2` + `media`; notes count = cards; cloze syntax preserved).
- Unit: offline sync queue logic (pure): enqueue, flush order, idempotent replay, partial failure keeps the rest.
- Integration: `submitReview` with a repeated `clientReviewId` is a no-op.
- E2E: Playwright with `context.setOffline(true)` after load → grade 3 cards offline → back online → state synced, counters right. Manifest + service worker registered (served over localhost).

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` + CI green; E2E output in PR; `pnpm build && pnpm start` smoke from a clean checkout; Lighthouse PWA "installable" check output (or the Chrome devtools installability result) in the PR.

## Allowed packages
`fflate` (zip) and `idb` (IndexedDB helper) — verify both current and maintained. Nothing else; no PWA plugins, no Anki libraries.

## Out of scope
Push notifications, Hindsight, multi-device conflict resolution beyond idempotent replay, sync of card edits, accounts, importing `.apkg`.
