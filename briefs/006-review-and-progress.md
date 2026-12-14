# Brief 006 — FSRS scheduling, daily queue, review UI, progress

**Goal.** The owner opens the app each day, reviews today's due cards one at a time with four grades, and sees how far along each book is — closing the "read → cards → review" loop (D18).

## Read first
`DECISIONS.md` D9, D11, D12, D28, D32; `AGENTIC.md` ("Scheduling logic is pure"); `docs/storage.md`.

## Deliverables
1. **Migration `00N_review.sql`** (additive): `review_state` (card_id PK, FSRS fields: due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review), `review_log` (card_id, rating, reviewed_at, state_before, due_before), and `settings` (key/value, seeded with `new_per_day=10`, `reviews_per_day=60`, `day_rollover_hour=4`, `timezone=Asia/Hong_Kong`). A card gets its `review_state` row lazily at first queue pull (new card), so existing cards need no backfill.
2. `src/scheduling/` — the **only** module that imports `ts-fsrs`: `gradeCard(state, rating, now) → nextState` (pure), `newCardState(now)`. Default FSRS parameters, `enable_fuzz` off for determinism; request retention 0.9.
3. `src/review/queue.ts`: `getTodayQueue(db, now)` → ordered list: due reviews first (oldest due first, capped at remaining `reviews_per_day` after today's `review_log`), then new cards (capped at remaining `new_per_day`, in chapter order, interleaved after every 3 reviews). Overflow stays due and rolls to tomorrow automatically (D12) — no backlog table. "Today" respects rollover hour + timezone. `submitReview(db, cardId, rating, now)` writes state + log in one transaction; double submit of the same card within one queue pass is rejected.
4. `src/review/progress.ts`: per book `{cardsTotal, cardsSeen, cardsMature (stability ≥ 21 d)}`, plus `streakDays` (consecutive days with ≥1 review ending today or yesterday) and today's counters `{newDone, newLimit, reviewsDone, reviewsLimit}`.
5. **UI** (mobile-first, 390 px, tap targets ≥ 44 px): `/review` one card at a time: front → tap to reveal back + quote + `p.N` + figure → four buttons Again/Hard/Good/Easy showing the next interval under each (from FSRS preview, pure). Cloze front shows `[…]`, reveal highlights the deletion. "All done for today" state with counters. Home page `/` gains a "Review (n due)" card, per-book progress bar and streak. Keyboard: space reveals, 1–4 grade.
6. Update README (Status + Local run) and `docs/review.md` (≤25 lines, includes an ASCII state diagram of a card: new → learning → review ⇄ relearning).

7. **Carry-over fix from 005 review**: on the scan screen (`005-real-scan-390.png`) the two figure cards show a tiny speck above the quote instead of a thumbnail: the figure image renders ~1 px (or fails). Fix it (min height / `object-contain`, real size, alt text from caption), add an E2E assertion that the thumbnail's `naturalWidth > 0` and its rendered box ≥ 80 px, and reuse the same figure component on the review card. Also hide the Next dev indicator in E2E screenshots.

## Seams: tests first
- `tests/unit/scheduling/` (the four cases required by AGENTIC): new card, lapse (Again on a review card → relearning, lapses+1), easy pass (longer interval than Good), daily-cap overflow. Plus: determinism (same input → same output), interval preview for all four grades.
- `tests/unit/review/` + integration on in-memory DB: queue caps (10 new / 60 reviews), overflow rolls to next day, rollover hour boundary (03:59 vs 04:01 HKT), new cards ordered by chapter, double-submit rejected, progress/streak math (gap day breaks streak, today-not-yet-reviewed keeps yesterday's streak).
- E2E (`e2e/`, same setup as brief 005): seed 12 cards → review 10 new via keyboard → "limit reached" appears for new cards → counters correct → progress bar moves. Screenshots at 390 px attached; be pixel-picky.

## Acceptance checks
`pnpm typecheck && pnpm lint && pnpm test` and CI green; E2E output in PR; a real local run on the sample-fixture deck, pasted.

## Allowed packages
`ts-fsrs` (verify current + maintained, note version in PR). Nothing else.

## Out of scope
PWA/offline, notifications, export, Hindsight, FSRS parameter optimisation, editing cards, per-book limits, suspend/bury.
