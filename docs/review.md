# Review
Code: `src/scheduling/` (FSRS, the only `ts-fsrs` importer), `src/review/`, screen `/review`.
Tests: `tests/unit/{scheduling,review}`, `e2e/`.

```text
            Good/Easy             Good (after steps)
   new ───────────────► learning ───────────────────► review ◄──────────┐
                           ▲  │ Again                    │ Again (lapse) │ Good/Easy
                           └──┘                          ▼               │
                                                     relearning ─────────┘
```

- `gradeCard(state, rating, now)` is pure: default FSRS weights, 90% retention, no fuzz;
  `previewIntervals` gives the due time per grade (shown under the buttons).
- **Today** = study day in `settings.timezone`, rolling over at `day_rollover_hour` (04:00 HKT).
- Queue: due reviews oldest first (cap `reviews_per_day` 60 minus today's), then new cards in
  chapter order (cap `new_per_day` 10 minus today's), one new after every three reviews. Cards
  over the cap stay due and simply show up tomorrow (D12); there is no backlog table.
- `submitReview` writes `review_state` + `review_log` in one transaction; a card that is not
  due (e.g. a second submit) is rejected. A card gets its state row at its first review;
  deleting a card removes its state but keeps its log.
- Progress per book: seen, mature (stability >= 21 d). Streak: consecutive study days with a review.
  Settings: `settings` table, bad values use defaults.
- Space reveals, 1-4 grade. A card still in a (re)learning step that is due later the same study day
  goes to the end of the current pass (`gradeInPass`, pure; the server accepts the early re-grade).
- Offline: `/review` loads `/api/review/today` (cached by `public/sw.js`), grades go to IndexedDB and are sent
  with a `clientReviewId` (stored once per card), see `docs/run.md`.
- **Chapters in review (D46):** table `chapter_review` (no row = in review). The chapters page has an "In review" switch per chapter;
  switched off, a chapter's *new* cards are not introduced, but cards already learned still come due. Home's due count
  follows. Chapters you have not read yet (e.g. 8-10 of ai-engineering) are switched off with
  `pnpm exec tsx scripts/disable-chapters.ts <slug> <n...>` (`--enable` to undo); the migration itself seeds nothing.
