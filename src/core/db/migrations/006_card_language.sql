-- Language a book's cards are written in (D47): 'en' or 'zh-HK'. Set from the text at first import; the owner can change it for future generation.
alter table books add column card_language text not null default 'en' check (card_language in ('en', 'zh-HK'));
