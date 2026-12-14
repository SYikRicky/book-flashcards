# Card generation

    pnpm generate <bookSlug> <chapterNo>     # needs the `claude` CLI logged in; no API key

```text
chapter JSON ──splitIntoWindows (6 pages)──► window ──ClaudeCliGenerator──► candidates
                                                         │ claude -p --output-format json --json-schema
                                                         ▼
                              dedupe by normalised front ──► insertCard (validateCard, D25)
                                                         │ invalid
                                                         ▼
                                  one retry for those items only (reasons sent back)
                                                         │ still invalid
                                                         ▼
                                              rejected (counted, never stored)
chapter_status = generated; re-running skips cards whose front already exists.
```

- Prompts: `src/generation/prompts/generate.md` and `fix.md` (plain files, edit freely).
- The prompt goes to the CLI on stdin; tools are disabled (`--tools ""`); `CLAUDE_MODEL`
  selects a model, otherwise the CLI default. 180 s timeout per call.
- Budget: 6-10 cards per chapter, split across windows (D31). Cards are Traditional Chinese
  (D21); the quote stays in the book's language and must sit inside one block (D29).
- Tests use a fake `CardGenerator` and a fake spawner. The opt-in live check:
  `GENERATE_LIVE=1 pnpm test tests/integration/generate_chapter/live`.
