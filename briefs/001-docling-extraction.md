# Brief 001 — Docling extraction pipeline

**Goal.** Turn one PDF into per-chapter JSON that later steps can trust: real text blocks in
reading order, figures with captions and bounding boxes, and the page number each block came
from.

## Deliverables

1. `tools/extract/` — a Python CLI, runnable with `uv run python -m extract <pdf> --out data/extracted/<slug>/`.
   - Uses **Docling** with layout + figure extraction enabled.
   - Emits one `chapter-<n>.json` per top-level heading found in the book's table of contents,
     plus `manifest.json` (title, page count, chapter list, extraction version).
   - Each block: `{type: paragraph|heading|figure|table, text, page, bbox, figure_path?}`.
   - Figures are written as PNG under `figures/` and referenced by `figure_path` + `caption`.
   - A block that has no page anchor is dropped and counted in `manifest.dropped_blocks`.
2. `tools/extract/tests/` — pytest tests against a **2-page public-domain fixture with one
   figure** committed under `tests/fixtures/` (tiny, <200 KB). Assert: chapter split, page
   anchors present, figure extracted with a caption.
3. `docs/extraction.md` — 20 lines: how to run it, what the JSON looks like, what is known to
   be imperfect.

## Allowed areas

`tools/extract/`, `docs/`, `tests/fixtures/` (public-domain only), root `pyproject.toml`.

## Not allowed

- Touching `app/`, `lib/`, or `DECISIONS.md`.
- Committing any real book, or any PDF whose licence is unclear.
- Adding OCR model downloads larger than what Docling bundles by default, without a note.

## Tests

`uv run pytest tools/extract/tests -q` must pass. Report the command output in the PR.

## Done when

- The CLI runs on the fixture and produces a manifest + two chapter files with page anchors.
- A figure produced a PNG and a caption in the JSON.
- `docs/extraction.md` matches reality (run it once from a clean checkout).
- CI green.

## Open question the builder must not guess

If the fixture has no table of contents, chapter splitting falls back to top-level headings —
record that fallback in `docs/extraction.md` rather than inventing a TOC parser.
