# Brief 010 — Section-aware windows and a length-proportional card budget

**Goal.** Make `pnpm generate <book> <n>` cover a long chapter's main sections: on chapter 5 (Prompt Engineering, 42 pages) it must produce about 20–30 validated cards that touch every substantive section instead of 7 cards with one per 6-page window.

## Read first
`DECISIONS.md` D5, D7, D8, D29, D31, D35, D43; `docs/generation.md`; `src/generation/windows.ts`, `generateChapter.ts`, `prompts/generate.md`. Measured failure (brief 009 run): 7 cards, one per window, because the budget was `floor(10 / windows)`. Missing topics: Introduction, Prompt vs Context, Context Length/Efficiency, the whole Best Practices section (clear instructions, persona, examples, output format, sufficient context, restricting knowledge, time to think, iterate, organise/version prompts), Proprietary prompts / reverse prompt engineering, Information Extraction, and the three defence levels.

## Deliverables
1. **Section-aware windows** (`splitIntoWindows`, still pure): break at heading blocks (the JSON carries no heading level; all headings count, so short or false headings like `User prompt:` must not create tiny windows). Rules, tune and document: a window ends at a heading once it holds ≥ ~1.5 pages (or ≥ ~2,500 characters) of text, is forced to end at 5 pages, and a trailing sliver merges into the previous window. A window carries its **outline** (the heading texts inside it). Blocks never split; page order kept; figures keep captions.
2. **Proportional budget** (replaces the 6–10 cap of D31): each window gets a quota of roughly one card per ~1,200 characters of text, clamped to 2–6; chapter target ≈ 0.5–0.7 cards/page, hard cap 40 per chapter. Make the numbers named constants in one file with a unit test. The quota and outline go into the prompt.
3. **Prompt** (`prompts/generate.md`): cover every distinct key idea in the window, one card per idea, breadth over detail; each substantive subsection under its outline gets at least one card; skip tables of contents, indexes, pure transitions and anecdotes; no near-duplicate cards inside one window; keep rules for verbatim single-block quotes, page, Traditional Chinese text, qa/cloze (D21, D26, D29).
4. **Idempotence**: re-running on chapter 5 must keep the 7 existing cards, add the new ones, and dedupe by normalised front (D35). Also dedupe within a run across windows.
5. `docs/generation.md` updated (diagram + constants).

## Seams: tests first
- `tests/unit/generation/`: windows break at headings after the min size; tiny/false heading does not split; max-pages forced break; sliver merge; outline captured; figures included; the quota function (clamps, proportionality, hard cap); pure and deterministic.
- Integration with a fake `CardGenerator`: quota and outline reach the generator; total ≤ cap; cross-window duplicate front skipped; existing cards untouched.
- Live opt-in test stays skipped in CI.

## Acceptance checks (real run, titles/topic names only in the PR; D3/D42)
- `pnpm generate ai-engineering 5` with real `claude -p`: cards total (including the 7 existing) between 20 and 40, **0 stored cards failing the validator**, all `source_page` within 235–276.
- **Coverage table**: for each of these topics, the number of cards whose quote lies in that section: Introduction to Prompting, In-Context Learning, Prompt vs Context, System/User prompt, Context length/efficiency, each Best-Practices subsection (instructions, persona, examples, output format, sufficient context, restrict knowledge, task decomposition, time to think, iterate, evaluate tools, organise/version), Defensive prompt engineering (proprietary prompts / reverse engineering, jailbreaking & injection, information extraction, defences). **Every substantive section needs ≥ 1 card**; list any with 0 and say why (e.g. section is two lines).
- Quality read of 10 randomly chosen cards: front is a real question/cloze, back is correct per the quote, not trivia; report the ratio you'd keep. If < 70 % you'd keep, tighten the prompt and rerun once, then tell me.
- Wall time and number of `claude -p` calls for the run, recorded in the PR (for cost awareness).
- `pnpm typecheck && pnpm lint && pnpm test` and CI green; scan-screen 390 px screenshot cropped to a few cards.

## Allowed packages
None.

## Out of scope
Embedding/semantic dedupe, LLM-judge grading of cards, a settings UI for the budget, other chapters (released after chapter 5 is verified), extractor changes.
