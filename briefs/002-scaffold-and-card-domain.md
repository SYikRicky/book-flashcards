# Brief 002 — TypeScript scaffold + card domain with cite validator

**Goal.** Stand up the TS project (CI-checked) and deliver `src/cards/`: the card schema and a validator that rejects any card whose `source_page` + `quote` cannot be found in the extracted chapter (D8, D25, D26).

## Read first
`DECISIONS.md` (D8, D21, D25, D26, D27), `docs/extraction.md` (the chapter JSON shape you validate against).

## Deliverables
1. **Scaffold** at repo root: `package.json` (pnpm, scripts `typecheck`, `lint`, `test`, `dev`), strict `tsconfig`, Vitest, ESLint, Next.js App Router + Tailwind with one placeholder page (`app/page.tsx`, text only). CI's existing node job must start running and pass (it keys on `package.json`). Commit `pnpm-lock.yaml`. `pnpm` is not installed locally: use `corepack enable` or equivalent, and note how in the PR.
2. **`src/cards/`** (public API via `src/cards/index.ts`):
   - `types`: `Card`, `NewCard`, `CardType`, `Chapter`/`Block` mirroring the extraction JSON (`page` 1-based, blocks as in docs/extraction.md).
   - `loadChapter(path)`: reads and parses a `chapter-<n>.json`, throws a typed error on a malformed file.
   - `normalizeText(s)`: lowercase-insensitive is NOT allowed; normalise only whitespace runs, soft hyphens, line-break hyphenation (`inter-\nnational` → `international`), and curly vs straight quotes.
   - `validateCard(card, chapter)` → `{ok: true} | {ok: false, reasons: CardError[]}`. Reasons (discriminated union): `missing_quote`, `missing_page`, `page_not_in_chapter`, `quote_not_on_page`, `empty_front`, `empty_back`, `cloze_without_deletion` (type cloze needs ≥1 `{{cN::…}}`), `qa_has_cloze_syntax`. Return all reasons, not just the first.
   - `figure_path`, when present, must equal a `figure_path` of a figure block on the card's page, else `figure_not_on_page`.
3. `docs/cards.md` (≤25 lines): the card shape and validation rules.

## Seams: write these tests first (Vitest, `tests/unit/cards/`)
- Fixture chapter JSON hand-written inline in the test (tiny, original text — **no real book text, no copyrighted sample**).
- One test per reason code above, plus: valid QA card passes; valid cloze passes; quote spanning a hyphenated line break passes; quote that is a *paraphrase* fails; right quote on the wrong page fails; multiple reasons are all reported; quote in another language (Chinese) matches verbatim.
- `loadChapter` on the real fixture output of the extractor is NOT required; a malformed-JSON test is.

## Acceptance checks
- `pnpm typecheck && pnpm lint && pnpm test` green locally and in CI; Python job still green.
- `validateCard` is pure (no fs, no clock); only `loadChapter` touches the filesystem.
- Commits are small, tests precede implementation in the history.
- No dead exports: delete anything unused.

## Allowed packages
`next`, `react`, `react-dom`, `typescript`, `tailwindcss` (+ postcss/autoprefixer as required), `vitest`, `eslint` + `eslint-config-next`, `@types/*`. Nothing else; if you need `zod` for parsing, you may add it with a one-line justification in the PR (check it is current and maintained).

## Out of scope
SQLite, FSRS, LLM calls, any real UI beyond the placeholder page, PWA, Hindsight, touching `tools/extract/`, `data/`, `briefs/`, `DECISIONS.md`. Do not add `better-sqlite3` yet (brief 003).

## Questions
Ask via the PR or `herdr agent prompt fc-planner "..."`. Do not guess on anything that touches a D-number.
