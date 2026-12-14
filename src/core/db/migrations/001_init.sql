create table books (
  id text primary key,
  title text not null,
  page_count integer not null,
  extraction_version text not null,
  source_dir text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

create table chapters (
  book_id text not null references books (id),
  number integer not null,
  title text not null,
  path text not null,
  first_page integer not null,
  last_page integer not null,
  primary key (book_id, number)
);

create table chapter_status (
  book_id text not null,
  number integer not null,
  status text not null default 'not_read' check (status in ('not_read', 'read', 'generated')),
  primary key (book_id, number),
  foreign key (book_id, number) references chapters (book_id, number)
);

create table cards (
  id text primary key,
  book_id text not null references books (id),
  chapter integer not null,
  type text not null check (type in ('qa', 'cloze')),
  front text not null,
  back text not null,
  source_page integer not null,
  quote text not null,
  figure_path text,
  tags text not null default '[]',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  foreign key (book_id, chapter) references chapters (book_id, number)
);

create index cards_by_chapter on cards (book_id, chapter);
