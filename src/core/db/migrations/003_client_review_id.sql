-- Lets an offline client replay a review safely: (card_id, client_review_id) is applied once.
alter table review_log add column client_review_id text;
create unique index review_log_client_review on review_log (card_id, client_review_id) where client_review_id is not null;
