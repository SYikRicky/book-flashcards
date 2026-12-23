# Card generation

    pnpm generate <bookSlug> <chapterNo>     # needs the `claude` CLI logged in; no API key

```text
chapter JSON ──splitIntoWindows (at headings)──► window + outline + quota ──ClaudeCliGenerator──► candidates
                                                         │ claude -p --output-format json --json-schema
                                                         ▼
                              dedupe by normalised front ──► insertCard (validateCard, D25)
                                                         │ invalid
                                                         ▼
                                  one retry for those items only (reasons sent back)
                                                         │ still invalid
                                                         ▼
                                              rejected (counted, never stored)
gap fill: every substantive section (>= 400 chars of text under its heading) with no card gets its own window, quota 1-2
                       (outline = that heading); a second run finds nothing.
chapter_status = generated; re-running skips cards whose front already exists (also across windows of one run).
```

- Prompts: `src/generation/prompts/generate.md` and `fix.md` (plain files, edit freely).
- The prompt goes to the CLI on stdin; tools are disabled (`--tools ""`); `CLAUDE_MODEL`
  selects a model, otherwise the CLI default. 180 s timeout per call.
- **Windows** break at heading blocks once a window holds >= 1,000 characters (about half a page) or one substantive section
  (a heading with >= 500 characters under it), so each section gets its own window; never span more than 5
  pages, and a trailing window under 800 characters merges into the previous one. Labels such as `User prompt:` or
  `SYSTEM` are not section headings. A window carries its outline (the headings inside it) into the prompt.
- **Budget (D43, replaces D31):** per window about one card per 1,200 characters (or 1 per section: a heading with >= 500 characters under it), 2 to 6, then scaled so the chapter
  stays near 0.85 cards per page and never above 50 new cards per run (cards already kept do not count), and a section-rich window is
  worth at least 1 card per section. All numbers live in
  `src/generation/budget.ts` (`BUDGET`). The prompt asks for every distinct idea, one card each, and at least one card
  per substantive subsection of the outline. Cards are written in the book's own language by default (D47, supersedes D21); the quote stays in the book's
  language and must sit inside one block (D29).
- Tests use a fake `CardGenerator` and a fake spawner. The opt-in live check:
  `GENERATE_LIVE=1 pnpm test tests/integration/generate_chapter/live`.

## Gap fill (D46)

`generateChapter` ends with `fillGaps`, and `pnpm generate <slug> <n> --fill-gaps` runs only that pass. A section is the
heading plus the blocks up to the next section heading (same position-based rule as the windows; two sections with the
same title stay distinct). A card covers a section when its quote lies in one of the section's blocks. Each uncovered
section gets one window with the heading as the only outline entry and a quota of 1 to 2 (`GAP_QUOTA`); validation,
dedupe by front and the one retry are the same as in the main pass (`windowWriter.ts`). Cards added this way are counted
in `gapFilled`, not in `inserted`.

## Figure cards (D50)

    pnpm generate-figures <slug> <n>     # also the last step of `pnpm generate`, `regenerate-chapter` and the app's Generate button

```text
listEligibleFigures (caption, PNG, both sides >= 150 px) ──not in processed_figures──► one `claude -p` call per figure
   image copied alone into a fresh temp dir = cwd;  --tools Read --restricted --safe-mode --strict-mcp-config
   prompt: caption + ocr_text + 2 paragraphs each side + the chapter's fronts        ──► 0 to 2 cards (type, front, back, tags)
   our code adds quote = caption, source_page, figure_path ──► insertCard (validateCard) ──► processed_figures
```

Only ever adds cards. A figure that gave 0 cards, or whose card was deleted, is not asked about again; one that failed or
gave an invalid card is reported and retried by the next run. The caption proves which figure is cited, not that the
answer is right: sample new cards against their images after a prompt change (`src/generation/prompts/figure.md`).

## Card language (D47)

`front` and `back` follow the book: `books.card_language` is `en` or `zh-HK` (migration 006, default `en`), set at the first
import by `detectCardLanguage` (30 % or more CJK characters in the first 200 text blocks means `zh-HK`) and never
overwritten by a re-import. Change it for future generation with `pnpm set-card-language <slug> <en|zh-HK>` or the select on
the book page. The quote is always the book's original text, in both modes.

    pnpm regenerate-chapter <slug> <n> [--confirm]

Dry run by default (prints how many cards it would delete). With `--confirm`: refuses, deleting nothing, if any of the
chapter's cards has a `review_state` or `review_log` row; otherwise runs `pnpm backup`, deletes the chapter's cards,
and runs `generateChapter` (with the gap fill). The chapter's "in review" switch is left alone.
