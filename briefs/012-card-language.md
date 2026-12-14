# Brief 012 — Cards follow the book's language; regenerate AI Engineering in English

**Goal.** Card text is written in the language of the book (English book → English cards), with a per-book override, and all 478 AI Engineering cards are replaced by English ones with nothing lost that matters.

## Read first
`DECISIONS.md` D21, D47 (supersedes D21); `src/generation/prompts/*.md`, `src/generation/types.ts` (`language: "zh-HK"` is hard-coded in the request), `src/books/`, `docs/generation.md`.

## Deliverables
1. **Per-book card language**: additive migration `books.card_language` (`en` | `zh-HK`, default `en`). `importBook` sets it on first import by detection: ≥ 30 % CJK characters in the first ~200 text blocks → `zh-HK`, else `en`; re-import never overwrites a value the owner changed. Pure `detectCardLanguage(blocks)` in `src/books/`.
2. **Override**: `pnpm set-card-language <slug> <en|zh-HK>` and a small select on the book page (≥ 44 px) that only affects *future* generation (state this in the UI hint).
3. **Generation**: `CardGenerator` request carries the book's `card_language`; prompts take it as a parameter (English: clear plain English, front a real question or cloze; zh-HK: current Traditional-Chinese/Cantonese rules). The quote is **always** the book's original text, verbatim in one block (D29) in both modes. Gap-fill uses the same language. No other languages in v1.
4. **Regenerate ai-engineering in English** — a CLI `pnpm regenerate-chapter <slug> <n> [--confirm]`: dry-run by default (prints how many cards it would delete). With `--confirm`: `pnpm backup` first, **refuses to delete any card that has a `review_state`/`review_log` row** (aborts that chapter and reports — today there are none, verify), deletes the chapter's remaining cards, runs `generateChapter` + gap-fill in English. Run it for chapters 1–10, one at a time.
5. Docs: `docs/generation.md` (language section), D21 note in `docs/cards.md`.

## Seams: tests first
- Pure: `detectCardLanguage` (English, Chinese, mixed below/above threshold, empty); prompt builder includes the language and keeps "quote verbatim in the book's language".
- Integration with fake generator: request language comes from the book; override respected; re-import keeps override; `regenerate-chapter` dry-run deletes nothing; refuses when a card has reviews; deletes + regenerates otherwise; backup taken.
- Existing tests that assume zh-HK are updated, not weakened.

## Acceptance checks (real run; counts and short cropped captures only, D3/D42)
- Before/after counts per chapter, all ten chapters, **0 validator failures**, section coverage report as in brief 011 (no substantive section with 0 cards), total roughly the same as before (≈ 450–500).
- **Language check** (script, paste the numbers): share of stored cards whose front and back contain CJK characters = **0 %** for ai-engineering.
- **Samples**: 5 cards from ch5 and 5 from ch7, front/back/page as text (quotes truncated to ≤ 100 chars), all English and sensible; flag any that read as trivia.
- Reviews lost: 0 (state `review_log` count before and after). Backup file name noted.
- `pnpm typecheck && pnpm lint && pnpm test`, E2E and CI green. Chapters 8–10 stay switched off (`chapter_review` untouched).

## Allowed packages
None.

## Out of scope
Translating cards in place, bilingual cards, languages other than `en` and `zh-HK`, editing cards, changing quotes, changing review/scheduling code.
