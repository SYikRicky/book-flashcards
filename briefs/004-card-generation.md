# Brief 004 — Card generation service

**Goal.** Given an imported chapter, produce validated, cited cards via the local `claude -p` CLI and store them, so that one function call turns "finished chapter N" into a deck for that chapter.

## Read first
`DECISIONS.md` D5–D8, D10, D21, D24–D26, D29, D31; `docs/cards.md`; brief 003's modules (`src/books`, `src/cards/store`).

## Deliverables
1. `src/generation/types.ts`: `CardGenerator` interface: `generate(request: {chapterTitle, blocks (one window), language: "zh-HK"}) → Promise<CandidateCard[]>`; `CandidateCard` = `NewCard` minus ids.
2. `src/generation/windows.ts`: `splitIntoWindows(chapter, pagesPerWindow = 6)`: pure; keeps page order, never splits a block, skips empty windows, includes figure blocks with their captions.
3. `src/generation/claudeCliGenerator.ts`: implements `CardGenerator` by spawning `claude -p --output-format json --json-schema <schema>` (command and args injectable; the spawner is a constructor parameter so tests never run the real CLI). Prompt text in `src/generation/prompts/generate.md`: rules = quote one block verbatim in the book's language, `source_page` from the block, front/back in Traditional Chinese (Cantonese phrasing allowed), qa or cloze only, describe figures in text, no trivia, 6–10 cards per chapter across windows. Timeout 180 s per call; non-zero exit or unparsable output → typed `GenerationError`.
4. `src/generation/generateChapter.ts`: `generateChapter(db, generator, bookId, chapterNo, {onProgress})`: for each window → generator → `validateCard` → `insertCard`; failed items retried once (items only); remaining failures counted in the result; dedupe by normalised `front` against existing cards of the chapter; sets `chapter_status` = `generated`. Returns `{inserted, rejected: {reasons, card}[], skippedDuplicates}`. Idempotent on re-run.
5. CLI `pnpm generate <bookSlug> <chapterNo>` using the real generator; prints counts.
6. `docs/generation.md` (≤25 lines): flow diagram (ASCII), prompt location, how to run.

## Seams: tests first
- `tests/unit/generation/`: `splitIntoWindows` (page grouping, no block split, figures included); the CLI generator with a fake spawner (parses valid JSON, throws `GenerationError` on exit≠0 / bad JSON / schema mismatch, passes prompt + schema, honours timeout).
- `tests/integration/generate_chapter/`: in-memory DB + imported tiny chapter + a **fake `CardGenerator`**: valid cards inserted; card with a fabricated quote rejected with `quote_not_on_page` and not stored; retry path (fake fixes item on 2nd call); duplicates skipped on second run; kept cards untouched; progress callback called per window.
- One opt-in smoke test (`GENERATE_LIVE=1`, skipped by default and in CI) that runs the real `claude -p` on the 2-page fixture chapter; run it once locally and paste the output into the PR.

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` and both CI jobs green. Live smoke run pasted in the PR (≥1 card inserted, all cards pass the validator). No API key anywhere. No real book text in git.

## Allowed packages
None new (use `node:child_process`). If you want `zod` for the CLI JSON schema, add it with a justification.

## Out of scope
Web UI, FSRS, review, export, Hindsight, image/occlusion cards, cost tracking, model choice UI (use the CLI default; allow `CLAUDE_MODEL` env passthrough only).
