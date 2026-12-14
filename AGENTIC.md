# AGENTIC — how work happens here

A deliberately light version of the CreditRent process. One coding agent, one reviewer, no
swarm.

## Roles

| Role | Who | May | Never |
|---|---|---|---|
| **Owner** | Yik | Decide scope, pick the book, accept v1 | — |
| **Reviewer / messenger** | Hermes | Relay the owner's decisions, review PRs, merge, keep `DECISIONS.md` current | Write product code in a builder's branch |
| **Builder** | one Claude Code session at a time | Implement a brief, open a PR, add tests | Change `DECISIONS.md`, add dependencies without a note in the PR, touch anything under `data/` |

## The loop

1. A brief lands in `briefs/NNN-<slug>.md`. It states: goal, allowed areas, tests to write,
   definition of done, and what *not* to do.
2. The builder works on a branch `feat/<n>-<slug>`, one PR per brief.
3. CI (typecheck, lint, unit tests) must pass. The builder reports what it ran.
4. Hermes reviews the diff against the brief and `DECISIONS.md`, then merges.
5. If the brief is ambiguous, the builder stops and asks — it does not guess. Questions reach
   the owner through Hermes, answers come back as a decision (`D<n>`), not as a chat memory.

## Rules that actually matter

- **No copyrighted text in git.** Books live in `data/books/` (gitignored); extracted JSON in
  `data/extracted/` (gitignored). Tests use small public-domain fixtures only.
- **Every card has a quote and a page.** The validator is not optional; a card that cannot
  cite the book is a bug, not a nice-to-have.
- **Scheduling logic is pure.** FSRS is called through one module with tests covering: new
  card, lapse, easy pass, daily-cap overflow. UI never computes intervals itself.
- **One source of truth.** Cards and schedules in SQLite; concepts mirrored to Hindsight,
  never read back for scheduling.
- **Migrations are additive.** A `data/` database must survive an upgrade without a rebuild.
- **Stop and ask** when: the brief conflicts with a decision, a dependency would be added, a
  copyrighted sample is needed for a test, or the change would touch more than the brief's
  allowed areas.

## Definition of done for v1

One real book → 30 cards → seven consecutive days of reviews → readable and reviewable on the
phone via the tailnet. Anything that does not move that sentence forward is v2.
