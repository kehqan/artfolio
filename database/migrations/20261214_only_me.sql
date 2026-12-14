-- "Only me" works (Dec 2026): an artist can keep a work off their public
-- page, Explore and venue browsing. The column is in the original schema;
-- this only makes sure it exists and has an index for the public filter.
-- Safe to run more than once.
alter table public.artworks add column if not exists visibility_online text;

create index if not exists artworks_user_shown_idx
  on public.artworks (user_id)
  where visibility_online is distinct from 'private';
