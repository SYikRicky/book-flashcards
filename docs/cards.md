# Cards

Code: `src/cards/` (public API `src/cards/index.ts`). Tests: `tests/unit/cards/`.

A card (D26) is `{id, book_id, chapter, type: "qa"|"cloze", front, back, source_page, quote,
figure_path?, tags[], created_at}`. `NewCard` is a card without `id` and `created_at`.
Cloze uses Anki syntax `{{c1::text}}`. Card text is in the book's language, `books.card_language` `en` | `zh-HK` (D47, supersedes D21); `quote`
stays in the book's language.

`loadChapter(path)` reads a `chapter-<n>.json` (shape: `docs/extraction.md`) and throws
`ChapterFormatError` if it is malformed. `validateCard(card, chapter)` is pure and returns
`{ok: true}` or `{ok: false, reasons}` with every failed rule (D8, D25):

| Code | Meaning |
|---|---|
| `invalid_type` | `type` missing or not `qa`/`cloze` |
| `empty_front` / `empty_back` | blank after trimming |
| `cloze_without_deletion` | type cloze, no `{{cN::…}}` in `front` |
| `qa_has_cloze_syntax` | type qa, but cloze syntax in `front` or `back` |
| `missing_quote` / `missing_page` | field absent or blank |
| `page_not_in_chapter` | no block of the chapter is on `source_page` |
| `quote_not_on_page` | quote is not inside a single block on that page |
| `figure_not_on_page` | `figure_path` (even `""`) is not a figure block on that page |

A card about a diagram (D50) cites the figure's caption: `quote` is the caption, `source_page` its page, `figure_path` its
image. All three are set by our code. The image shows only on reveal, with the back.

`normalizeText` is applied to both quote and block text before comparing: it collapses
whitespace, drops soft hyphens, joins line-break hyphenation (`inter-\nnational`) and maps
curly quotes to straight. A quote also matches when the block keeps the line-break hyphen
(`well-\nknown` matches `well-known`). It never changes case. A quote must sit inside one block; a quote
spanning two blocks (e.g. across a page break) is rejected.
