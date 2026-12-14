# Decisions

Numbered, dated, and each one says *why*. The coding agent implements these; it does not
re-litigate them. When something here is wrong, add a new `D` entry that supersedes the old
one instead of editing history.

| # | Decision | Why |
|---|---|---|
| D1 | 2026-12-14. **v1 scope**: one book → generate cards → daily review → a progress indicator. Nothing else. | A side project dies from doing too much at once. |
| D2 | 2026-12-14. **Single user** (the owner), served from his Mac mini over the tailnet. No accounts, no signup. | Multi-user means auth, isolation and abuse handling — 3× the work for zero benefit today. |
| D3 | 2026-12-14. **Code is public; books, extracted text and cards are local and gitignored.** | The book is copyrighted; a public repo may not carry its text. |
| D4 | 2026-12-14. **PDF extraction with Docling**, keeping figures, captions, reading order, page anchors, and emitting structured JSON with bounding boxes. | Layout-aware extraction is the only way a figure-heavy book survives; Docling's newer layout model scores ~24% mAP above its previous one. Card quotes need page anchors anyway. |
| D5 | 2026-12-14. **Digest per chapter, on demand**: the user says which chapter he finished; only that chapter is processed. | Whole-book digestion is slower, costlier and produces cards for pages he may never read. |
| D6 | 2026-12-14. **Figures are stored with their captions**, and cards describe them in text. No image-occlusion exercises in v1. | Occlusion is a whole editor UI; the concept still lands if the figure is shown and described. |
| D7 | 2026-12-14. **Card generation is automatic**; the user deletes bad cards while reviewing. **Mitigation**: a per-chapter “scan the cards” screen (swipe to delete) so a chapter is checked in ~3 minutes. | Speed matters more than curation here, but an unreviewed deck drifts into trivia; the scan pass is the cheap guard. |
| D8 | 2026-12-14. **Every card must carry `source_page` and `quote`** from the extracted chapter. Inserting a card without both fails validation. | This is the anti-hallucination gate: no quote, no card. |
| D9 | 2026-12-14. **Scheduling uses FSRS** (`ts-fsrs`, MIT), not SM-2. | FSRS models memory stability; the same retention needs 20–30% fewer reviews than SM-2, and the library is maintained. |
| D10 | 2026-12-14. **Card types in v1: Q→A and Cloze.** | Two types cover most book material; more types mean more editors and more review UI. |
| D11 | 2026-12-14. **Four-key grading**: Again / Hard / Good / Easy. | FSRS is trained on four grades; collapsing to two throws away its model. |
| D12 | 2026-12-14. **Daily limits**: 10 new cards, 60 reviews; overflow rolls to the next day. | Backlog is the number-one reason people abandon spaced repetition. |
| D13 | 2026-12-14. **Next.js + SQLite**, run on the mini over the tailnet. | Fast to build, one file to back up, no hosting bill, and the phone reaches it through Tailscale. |
| D14 | 2026-12-14. **This app owns cards and scheduling; Hindsight owns concepts.** The app writes concept summaries to a Hindsight bank; it never reads scheduling state from it. | Two sources of truth for the same fact always drift. (Learned the hard way on the CreditRent project.) |
| D15 | 2026-12-14. **Storage format**: internal JSON, plus export to `.apkg` and CSV (`front, back, tags, source_page, quote`). | Export is cheap to add now and expensive to retrofit; it also makes the data future-proof against this app dying. |
| D16 | 2026-12-14. **Borrow patterns from existing OSS, write our own code.** | The pipeline is small enough to own; forking imports someone else's architecture and constraints. |
| D17 | 2026-12-14. **Process**: one builder session + Hermes as reviewer/merger, PR per task, CI runs tests. No planner/developer swarm. | The CreditRent process exists for a 7-agent team; here it would be slower than writing the code. |
| D18 | 2026-12-14. **v1 is done** when: one real book → 30 cards → seven consecutive days of reviews → readable and reviewable on the phone. | A concrete finish line prevents endless polish. |
| D19 | 2026-12-14. **First book**: the owner supplies it. Until then the pipeline is built and tested against a small public-domain PDF with figures. | No book, no blocker: public fixtures keep the build moving. |
| D20 | 2026-12-14. **PWA, not a native app.** Installable, offline review. | Native means store review and a second codebase for zero learning benefit. |
| D21 | 2026-12-14. **Mixed-language books**: cards are written in the owner's language (Cantonese / Traditional Chinese), quotes stay in the book's original language. | He reads English books but thinks in Cantonese; translating the quote would break the citation. |
