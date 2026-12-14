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
  per substantive subsection of the outline. Cards are Traditional Chinese (D21); the quote stays in the book's
  language and must sit inside one block (D29).
- Tests use a fake `CardGenerator` and a fake spawner. The opt-in live check:
  `GENERATE_LIVE=1 pnpm test tests/integration/generate_chapter/live`.
