# Run it on the Mac mini and install it on the phone

```text
phone (PWA) ──https──► tailscale serve ──► 127.0.0.1:3010 (pnpm start, launchd) ──► data/flashcards.sqlite
```

1. Build and try it: `pnpm install && pnpm build && pnpm start` (binds `127.0.0.1:3010`; `PORT=...` changes it, `HOST=0.0.0.0` opts in to
   all interfaces, D32). Port 3010 because 3000 is taken on the mini (Hermes WhatsApp bridge). Data lives in `data/` (or `$FLASHCARDS_DB`, `$EXTRACTED_DIR`).
2. **Always on (launchd).** Copy `scripts/launchd/com.bookflashcards.plist.template` to
   `~/Library/LaunchAgents/com.bookflashcards.plist`, replace `__PROJECT_DIR__` and `__HOME__`, then run
   `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.bookflashcards.plist`.
   Stop with `launchctl bootout gui/$(id -u)/com.bookflashcards`. Log: `~/Library/Logs/book-flashcards.log`.
3. **HTTPS for the phone** (a service worker needs https): `tailscale serve --bg --https=8443 3010` (443 is already served by another app), then open
   `https://<mini>.<tailnet>.ts.net:8443`. Never use Funnel; this app has no login.
4. **Install:** in Safari/Chrome on the phone, Share → Add to Home Screen. Open Review once while online:
   today's cards and figures are saved on the phone. Grades made offline are stored on the phone and sent
   when you are back online (each is applied once, so a retry never double-counts).
5. **Backup:** `pnpm backup` writes a new `data/backups/YYYY-MM-DDTHHMMSS.sqlite` (UTC, never overwrites) (SQLite's online backup, safe while the app runs)
   and keeps the last 14. Daily at 04:30: use `com.bookflashcards.backup.plist.template` the same way. To restore, stop
   the app and copy a backup over `data/flashcards.sqlite`.
6. **Update:** `git pull && pnpm install`, then `launchctl kickstart -k gui/$(id -u)/com.bookflashcards` (it rebuilds on start).
7. **Export:** on a book's page, **CSV** or **Anki (.apkg)**. In Anki: File → Import.

Not done by the app: it never runs `tailscale` or `launchctl` for you.
