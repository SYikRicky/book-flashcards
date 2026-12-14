-- Concept entries waiting for, or already sent to, the optional Hindsight mirror (D38). Write-only; nothing reads it back for cards or scheduling.
create table concept_outbox (
  entry_id text primary key,
  payload_hash text not null,
  status text not null check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  last_error text,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
