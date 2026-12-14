-- Already run on the live database in November 2026. Added to the repository
-- in December 2026 so the database can be rebuilt and reviewed from here.

-- Artomango: "Where can my work go?" (artists-first launch)
-- Run once in the Supabase SQL editor. Safe to run again.

-- 1. "Open to a wall" on works.
--    null = not offered; 'sale' = hang it and sell it; 'loan' = hang it, not for sale;
--    'either' = happy with both.
alter table public.artworks
  add column if not exists wall_terms text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'artworks_wall_terms_check') then
    alter table public.artworks
      add constraint artworks_wall_terms_check check (wall_terms in ('sale', 'loan', 'either'));
  end if;
end $$;

create index if not exists artworks_wall_terms_idx on public.artworks (wall_terms) where wall_terms is not null;

-- 2. Café and venue suggestions from artists ("Suggest a café we should invite").
--    Artists can add suggestions; only admins can read them.
create table if not exists public.venue_suggestions (
  id uuid primary key default gen_random_uuid(),
  suggested_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  city text check (char_length(city) <= 120),
  contact text check (char_length(contact) <= 300),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.venue_suggestions enable row level security;

drop policy if exists "Artists can suggest venues" on public.venue_suggestions;
create policy "Artists can suggest venues" on public.venue_suggestions
  for insert to authenticated with check (suggested_by = auth.uid());

drop policy if exists "Admins can read venue suggestions" on public.venue_suggestions;
create policy "Admins can read venue suggestions" on public.venue_suggestions
  for select using (public.is_admin());

drop policy if exists "Admins can delete venue suggestions" on public.venue_suggestions;
create policy "Admins can delete venue suggestions" on public.venue_suggestions
  for delete using (public.is_admin());

-- 3. "Art for our walls" posts from venues.
--    Wall details (size, how long, sold or not, commission) live in a small JSON field.
alter table public.pool_requests
  add column if not exists details jsonb;

--    If an older check limits request_type to a fixed list, drop it: the app
--    decides which types exist (now including 'walls').
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.pool_requests'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%request_type%'
  loop
    execute format('alter table public.pool_requests drop constraint %I', c.conname);
  end loop;
end $$;
