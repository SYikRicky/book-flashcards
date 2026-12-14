# Brief 009 — Chapter-opener splitting (real book: AI Engineering)

**Goal.** Re-extract `/Users/yik/Documents/AI Engineering.pdf` so the imported book has its real chapters 1–10 (number = the printed chapter number, chapter 5 = "Prompt Engineering"), with front matter, TOC entries and back matter gone, then prove `pnpm generate ai-engineering 5` yields cited cards that cover lesson 5.

## Read first
`DECISIONS.md` D3, D4, D18, D19, D42; `docs/extraction.md`; `tools/extract/src/extract/pipeline.py` (`split_chapters`). Fact base (inspected from the current output, `data/extracted/ai-engineering/`, 367 over-split chapters, 535 pages): real openers are *heading blocks* shaped `CHAPTER <n> <Title>` (e.g. ch. 2 starts on PDF page 73, ch. 5 on 235, ch. 7 on 331) **or** a bare `CHAPTER <n>` heading with the title in the next heading/text block (ch. 1 on page 25, ch. 10 on page 473). The TOC repeats the same names as plain entries on early pages, and front matter (cover, praise, preface, revision history) precedes ch. 1. Back matter (index, about the author, colophon, ads) follows the last chapter.

## Deliverables
1. `split_chapters` gains an **opener strategy** (pure function, in its own module `tools/extract/src/extract/openers.py`):
   - An opener is a heading block whose text matches `^\s*CHAPTER\s+(\d+)\b\s*(.*)$` (case-insensitive) **and** is the *first* occurrence for that number with a page ≥ the previous opener's page (TOC repeats are rejected because their numbers/titles appear earlier than real content, in a run of consecutive entries; define a rule, document it, test it). If the title part is empty, take it from the next heading or short text block on the same page.
   - Chapter `number` = the printed number; `title` = the title only (no "CHAPTER 5"). Chapter ends where the next opener begins; the last chapter ends at the first back-matter marker (a heading matching `Index|About the Author|Colophon` after the last opener) or the document end.
   - Everything before the first opener and after the back-matter marker is dropped and counted in a new `manifest.dropped_front_matter_blocks` / `dropped_back_matter_blocks`.
   - **Fallback**: if fewer than 2 openers are found, use today's heading-depth strategy unchanged (the sample fixture must keep working). Manifest records `split_strategy: "openers" | "heading_depth"`.
2. Re-extract the real book (`uv run python -m extract "/Users/yik/Documents/AI Engineering.pdf" --out data/extracted/ai-engineering/`), delete stale `chapter-*.json` from the old run first, and re-import (`pnpm import-book data/extracted/ai-engineering`). Re-import must not leave the 367 old chapter rows behind: if `importBook` keeps chapters that no longer exist in the manifest, add a safe prune (only chapters with **no cards**, additive migration not needed) with tests, and keep any chapter that has cards.
3. `docs/extraction.md` updated (strategy, rule for rejecting TOC entries, known limits).

## Seams: tests first (Python, `tools/extract/tests/`; synthetic blocks only — **no book text in git, D3**)
- Pure unit tests on hand-built block lists: both opener shapes; title taken from the next block; TOC run of `CHAPTER n` entries on early pages ignored in favour of the real openers; front matter dropped and counted; back matter cut at the marker; numbers non-contiguous in input kept as printed; <2 openers → heading-depth fallback; opener on the same page as the previous (rejected only if it violates the rule you documented).
- Existing fixture tests stay green.

## Acceptance checks (real run, paste in PR — titles/counts only, no book passages)
- Manifest: `split_strategy: openers`, exactly chapters 1–10 with titles; list `number, title, first page, block count`. Chapter 5 = Prompt Engineering starting at PDF page 235 (±1). Chapters 2, 3, 4, 6, 7, 8, 9 begin at pages 73, 137, 183, 277, 331, 387, 429 (±1).
- `pnpm import-book` → library shows 10 chapters; no stale zero-card chapters.
- `pnpm generate ai-engineering 5` runs with the real `claude -p`: 6–10 cards inserted, **0 stored cards failing the validator**, every card's `source_page` within chapter 5's page range, quotes not trivially short. Then open the scan screen in the app (390 px screenshot to `docs/screenshots/`) and attach it — screenshots of cards are fine only if they do not reproduce long passages; crop or blur if in doubt.
- **Quality read** (you, the developer, not me): read the cards against chapter 5's own section headings and report which main topics the deck covers and which it misses (list topic names only). If coverage is poor (a main section has no card), say so; I will decide whether generation needs per-section windows (D31 uses 6-page windows).
- All CI jobs green; `pnpm typecheck && pnpm lint && pnpm test` pass.

## Allowed packages
None.

## Out of scope
Generating chapters other than 5 (I will release 1–4, 6–7 right after chapter 5 is verified), OCR, TOC/outline parsing from the PDF, UI changes beyond what the stale-chapter prune needs, committing any extracted output or book text, touching `data/` contents in git.
