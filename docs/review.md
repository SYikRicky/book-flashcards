# Review

Code: `src/scheduling/` (FSRS, the only importer of `ts-fsrs`), `src/review/` (queue, grading,
progress), screen at `/review`. Tests: `tests/unit/scheduling`, `tests/unit/review`, `e2e/`.

```text
            Good/Easy             Good (after steps)
   new ───────────────► learning ───────────────────► review ◄──────────┐
                           ▲  │ Again                    │ Again (lapse) │ Good/Easy
                           └──┘                          ▼               │
                                                     relearning ─────────┘
```

- `gradeCard(state, rating, now)` is pure: default FSRS weights, 90% retention, no fuzz.
  `previewIntervals` gives the due time under each grade (shown under the buttons).
- **Today** = study day in `settings.timezone`, rolling over at `day_rollover_hour` (04:00 HKT).
- Queue: due reviews oldest first (cap `reviews_per_day` 60 minus today's), then new cards in
  chapter order (cap `new_per_day` 10 minus today's), one new after every three reviews. Cards
  over the cap stay due and simply show up tomorrow (D12); there is no backlog table.
- `submitReview` writes `review_state` + `review_log` in one transaction; a card that is not
  due (e.g. a second submit) is rejected. A card gets its state row at its first review.
  Deleting a card removes its state but keeps its log (streak and counters stay right).
- Progress per book: total, seen, mature (stability >= 21 d). Streak = consecutive study days
  with a review, ending today or yesterday.
- Keys: Space reveals, 1 Again, 2 Hard, 3 Good, 4 Easy. The queue is fixed when the page loads.
- Settings live in the `settings` table (edit with SQL; no UI in v1).
