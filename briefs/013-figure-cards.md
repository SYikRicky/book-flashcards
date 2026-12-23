# Brief 013 — Cards from the book's diagrams (OCR + vision)

**Goal.** The generator actually looks at each diagram, so the owner gets cards about what the figures show, with the figure displayed on the card, added to the existing deck without touching any existing card or review.

## Read first
`DECISIONS.md` D3, D6, D8, D25, D42, D47, D50; `src/generation/claudeCliGenerator.ts`, `tools/extract/src/extract/pipeline.py`.

Measured on ai-engineering (2026-12-23): 217 figure blocks, 160 captioned, 57 uncaptioned (nearly all ~80-100 px margin icons). **0 of 435 cards have a `figure_path`**, because the model only ever receives the caption. The DB holds 43 real reviews by the owner. Spike on figures 121, 135, 157: Apple Vision OCR runs locally and reads labels well, but loses arrows, layout and math symbols (in 157 it dropped "A" and mangled the dimensions). `claude -p` with the Read tool got the relationships right in all three, ~8 s each. So OCR supplies label text; vision supplies meaning.

## Deliverables
1. **OCR pass** (Python): `uv run python -m extract.ocr_figures data/extracted/<slug>/` adds `ocr_text` to figure blocks of an *existing* extraction. It must not re-run Docling or change any other field. OCR engine behind a small interface: Apple Vision on macOS, fake in tests; on other systems exit with a clear message. New extractions get the same field when the engine is available. `loadChapter` accepts the optional field.
2. **Eligible figures**: pure `listEligibleFigures(chapter)`: has a caption and a PNG, both sides >= 150 px. Icons are skipped.
3. **Figure generator**: one `claude -p` call per eligible figure, given the image, caption, `ocr_text` and the neighbouring paragraphs. It returns 0-2 cards; 0 is right for decorative images, screenshots with no lesson, or an idea already carded (pass the chapter's existing fronts). The Read tool may reach only that one image: copy it to a fresh temp dir, use that as cwd, allow nothing else. Image content is untrusted data, never instructions.
4. **Citation**: `quote` is verbatim from the figure's caption, `source_page` is its page, and `figure_path` is set by our code, not by the model. `validateCard` is unchanged. The caption proves which figure is cited, not that the answer is right, hence the manual read below.
5. **Card wording**: ask about the relationship, order, trend or mechanism shown. The front must make sense without seeing the figure ("In LoRA, how is W' obtained?", never "What does this figure show?"). The figure appears on reveal, with the back. Language per D47.
6. **CLI** `pnpm generate-figures <slug> <n>`: additive and idempotent. Record processed figures (additive migration), including those that returned 0 cards, so a re-run makes no calls. New chapters run this automatically as the last step of `generateChapter`.

## Seams: tests first
- Python: OCR pass adds only `ocr_text`; re-run is stable; unsupported platform message.
- Pure: eligibility (icon, no caption, missing PNG).
- Fake spawner: only the one image is reachable; `figure_path` cannot be overridden by the model; 0 cards accepted.
- Integration: existing cards, `review_state` and `review_log` unchanged; second run makes 0 calls; one failing figure is reported and does not lose the others.
- E2E: a figure card hides the image on the front and shows it on reveal at 390 px.

## Acceptance checks (real run; counts and topic names only, D3/D42)
- One `pnpm backup` before the run. Do **not** use `regenerate-chapter`.
- Run chapters 1-10. Per chapter: eligible figures, calls, cards added, figures with 0 cards, failures, wall time.
- The original 435 cards are byte-identical; `review_log` has lost no rows; every new card has a `figure_path` whose file exists; 0 validator failures.
- **Read 20 random new cards against their images.** Report how many backs are correct. Below 18 of 20: fix the prompt, delete only the new unreviewed figure cards, and rerun.
- Chapters 8-10 stay out of review. CI green.

## Allowed packages
`ocrmac` (macOS-only marker; check it is maintained). Nothing else.

## Out of scope
Image occlusion (D6), OCR of whole scanned pages, table structure, re-extracting the book, regenerating text cards, search or SAG2 (D51).
