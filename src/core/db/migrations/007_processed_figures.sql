-- Figures the figure generator has already looked at (D50), including those that gave 0 cards, so a re-run makes no calls.
create table processed_figures (
  book_id text not null references books (id),
  chapter integer not null,
  figure_path text not null,
  processed_at text not null default (datetime('now')),
  primary key (book_id, chapter, figure_path)
);
