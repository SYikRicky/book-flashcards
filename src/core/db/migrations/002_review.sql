create table review_state (
  card_id text primary key references cards (id) on delete cascade,
  due text not null,
  stability real not null,
  difficulty real not null,
  scheduled_days integer not null,
  learning_steps integer not null,
  reps integer not null,
  lapses integer not null,
  state integer not null,
  last_review text
);

-- No foreign key: review history outlives a deleted card (streaks and daily counters stay correct).
create table review_log (
  id integer primary key autoincrement,
  card_id text not null,
  rating integer not null,
  reviewed_at text not null,
  state_before integer not null,
  due_before text not null
);

create index review_log_by_time on review_log (reviewed_at);
create index review_state_by_due on review_state (due);

create table settings (
  key text primary key,
  value text not null
);

insert into settings (key, value) values
  ('new_per_day', '10'),
  ('reviews_per_day', '60'),
  ('day_rollover_hour', '4'),
  ('timezone', 'Asia/Hong_Kong');
