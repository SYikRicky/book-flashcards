# Storage

One SQLite file: `$FLASHCARDS_DB`, default `data/flashcards.sqlite` (gitignored, D3/D13).
`openDb()` (`src/core/db/`) creates it, enables foreign keys and runs migrations.

Migrations are numbered `src/core/db/migrations/NNN_name.sql`, applied once each in a
transaction and recorded in `schema_migrations`. Never edit a merged migration; add a new one.
They must be additive so an existing database survives an upgrade.

Tables: `books` (id = extraction directory name), `chapters` (path to the chapter JSON, first
and last page), `chapter_status` (`not_read | read | generated`), `cards` (D26 shape; `tags`
is JSON text). Chapter text stays on disk, not in the DB.

    pnpm import-book data/extracted/<slug>

Re-importing updates titles, paths and page ranges; it never deletes cards or resets status.
`insertCard` loads the chapter JSON and runs `validateCard`; an invalid card is refused with
its reasons and nothing is written.

`review_log.client_review_id` (migration 003) makes an offline replay idempotent: a repeated
`(card_id, client_review_id)` is a no-op. `pnpm backup` copies the database to `data/backups/`.
Exports: `src/export/` (`exportCsv`, `exportApkg`); the `.apkg` is built in memory with `fflate`.
