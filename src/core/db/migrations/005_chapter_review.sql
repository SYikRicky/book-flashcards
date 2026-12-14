-- Which chapters feed the daily review (D46). A chapter without a row is in review; a row with enabled = 0 keeps its new cards out of the queue.
create table chapter_review (
  book_id text not null references books (id),
  chapter integer not null,
  enabled integer not null default 1 check (enabled in (0, 1)),
  primary key (book_id, chapter)
);
