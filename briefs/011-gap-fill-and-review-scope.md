# Brief 011 — Fill uncovered sections; choose which chapters enter review

**Goal.** (a) No substantive section of a generated chapter is left without a card; (b) the owner decides which chapters feed the daily review, so cards from chapters he has not read yet (8–10) do not show up.

## Read first
`DECISIONS.md` D5, D12, D31, D35, D43–D45; `src/generation/` (windows, budget, generateChapter), `src/review/queue.ts`, `docs/generation.md`, `docs/review.md`. Measured on the real book (455 cards, 0 rejected): sections with 0 cards were ch4 "Open source, open weight, and model licenses", ch5 "Provide examples", "Effort", "Readability", ch8 "Clean and Filter Data", ch9 "Model compression". Cause: short sections share a window with a longer neighbour and the model picks the neighbour; the 40/50 cap was not the cause.

## Deliverables
1. **Gap-fill pass** in `src/generation/`: pure `findUncoveredSections(chapter, cards)` → sections (heading + the blocks up to the next heading of the same or shallower position; treat a heading as substantive if its section has ≥ ~400 characters of paragraph text) in which no stored card's `source_page`+`quote` falls inside the section's blocks. `fillGaps(db, generator, bookId, chapterNo)` then runs **one window per uncovered section** with quota 1–2 (outline = that heading only), same validation/dedupe as `generateChapter`, and is idempotent (second run finds nothing to fill). Expose it as `pnpm generate <slug> <n> --fill-gaps` and make `generateChapter` call it automatically as its last step (counted in the result as `gapFilled`). Duplicate headings (e.g. two sections both titled the same) are distinct sections by position, not by text.
2. **Review scope**: additive migration `chapter_review` (book, chapter, `enabled` default 1). `getTodayQueue` only draws **new** cards from enabled chapters; **due** cards of a chapter disabled later still come due (do not strand learning). A toggle on the chapters page ("In review" switch per chapter, ≥ 44 px) and the count of cards in each. Home page's "n new available" respects it. Migration seeds `enabled = 0` for ai-engineering chapters 8, 9, 10 (the owner has not read them; he can switch them on); everything else stays enabled. Put the seed in a **one-off script** `scripts/disable-chapters.ts <slug> <n...>` run by you against the local DB rather than in the migration, so the migration stays generic.
3. `docs/generation.md` and `docs/review.md` updated.

## Seams: tests first
- Pure: uncovered-section detection (covered / uncovered / short section ignored / duplicate headings by position / quote on a section boundary page), gap window construction (outline, quota 1–2).
- Integration with fake generator: gaps filled once, second run no-op, validator-rejected gap card not stored, existing cards untouched.
- Queue: disabled chapter's new cards excluded, its due cards still served, re-enable brings them back, 10/day cap unchanged; E2E: toggle a chapter off → home "new available" drops by that chapter's count.

## Acceptance checks (real run; section/topic names and counts only, D3/D42)
- Run `--fill-gaps` on ch4, 5, 8, 9 (and 1–3, 6, 7, 10 to see they report nothing or fill real gaps): the six sections above now each have ≥ 1 card; report the list of sections filled per chapter and total new cards (expected well under 20), 0 validator failures. Re-run shows 0.
- Chapters 8–10 disabled locally; home shows new cards available = cards of chapters 1–7 only, daily new limit still 10. Screenshot (390 px, cropped to counters, no passages).
- `pnpm typecheck && pnpm lint && pnpm test`, E2E and CI green; `pnpm backup` before touching the DB.

## Allowed packages
None.

## Out of scope
Card editing, semantic dedupe, rebalancing new-card order across chapters, auto-enabling on "finished reading", changing daily limits.
