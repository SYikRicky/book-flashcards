# Brief 014 — Remove OCR; vision reads the figures alone

**Goal.** Delete the OCR pass added in brief 013, because the vision call already reads the words in a diagram, with no change to any stored card or review.

## Read first
`DECISIONS.md` D50, D52; `src/generation/figures/`, `src/generation/prompts/figure.md`, `tools/extract/src/extract/`.

## Deliverables
1. Delete `ocr.py`, `ocr_figures.py`, `test_ocr.py`, the OCR step in `cli.py`/`pipeline.py`, and the `ocrmac` dependency (update the lockfile).
2. Remove `ocr_text` from the TypeScript types, loader, figure generator and prompt. `loadChapter` must still accept existing chapter files that contain `ocr_text` and ignore it.
3. The prompt tells the model to read the labels in the image itself.
4. Update `docs/extraction.md` and `docs/generation.md`.

## Seams: tests first
- The figure prompt contains no OCR section.
- A chapter file with a leftover `ocr_text` still loads.

## Acceptance checks
- `git grep -i ocr` finds only `briefs/`, `DECISIONS.md`, the leftover-field test, and the existing "scanned PDFs are not supported" notes and `do_ocr=False`.
- Without writing to the real DB, run the new prompt on 5 label-heavy figures (include 135 and 157) and compare each answer with its image. Report how many are correct. If label errors appear, stop and tell me.
- Real DB: card count and `review_log` count are the same before and after. Do not regenerate cards.
- All tests and CI green. Run independent checks (typecheck, lint, unit tests, Python tests) in parallel.
- **Still owed from brief 013**: the result of reading 20 random figure cards against their images (how many backs are correct). Report it, or do it now.

## Allowed packages
None; one is removed.

## Out of scope
Editing extracted data under `data/`, regenerating cards, "ask my book" (declined, D52).
