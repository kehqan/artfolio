-- Places to ask, part 2 (Kasra 2026-12-16).
--
-- 1. wish_keeps: "Keep" a place for later (no fitting work yet). It stays in
--    Places to ask, marked, and shows in Open for you. Keepers hear first when
--    the wall opens, like askers.
-- 2. wish_seen: which artists have seen a place (once per artist), so admins
--    see an ask rate. Written by wish_seen_mark() only.
-- 3. wish_places.reviewed: an admin looked at a place an artist suggested
--    ("Not now" keeps it hidden and out of the Suggested list).
-- 4. wish_feed now returns kept and keeps; admin_wish_places returns keeps
--    and seen; admin_wish_works lists the works offered for a place with how
--    many asks they are in; admin_wish_merge moves a suggestion's asks and
--    keeps into an existing place.
-- 5. "Not for me" is gone from the app (artists may change their mind);
--    wish_skips stays so nothing is lost, but nothing reads it any more.
--
-- Run after 20261213_wish_places.sql. Safe to run more than once.

-- ─── 1. Keep ──────────────────────────────────────────────────────────────
create table if not exists public.wish_keeps (
  place_id uuid not null references public.wish_places (id) on delete cascade,
  artist_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, artist_id)
);
create index if not exists wish_keeps_artist_idx on public.wish_keeps (artist_id, created_at desc);
alter table public.wish_keeps enable row level security;
revoke all on public.wish_keeps from anon;
grant select, insert, delete on public.wish_keeps to authenticated;

drop policy if exists "Artists see their keeps" on public.wish_keeps;
create policy "Artists see their keeps" on public.wish_keeps
  for select to authenticated using (artist_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Artists keep places" on public.wish_keeps;
create policy "Artists keep places" on public.wish_keeps
  for insert to authenticated
  with check (artist_id = (select auth.uid())
    and exists (select 1 from public.wish_places p where p.id = place_id and p.published));
drop policy if exists "Artists let go of keeps" on public.wish_keeps;
create policy "Artists let go of keeps" on public.wish_keeps
  for delete to authenticated using (artist_id = (select auth.uid()) or public.is_admin());

drop trigger if exists rate_guard on public.wish_keeps;
create trigger rate_guard before insert on public.wish_keeps
  for each row execute function public.rate_guard('wish_keep', '30', '200', '500');

-- ─── 2. Seen ──────────────────────────────────────────────────────────────
create table if not exists public.wish_seen (
  place_id uuid not null references public.wish_places (id) on delete cascade,
  artist_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, artist_id)
);
alter table public.wish_seen enable row level security;
revoke all on public.wish_seen from anon, authenticated;
-- No policies: only the functions below read and write it.

create or replace function public.wish_seen_mark(p_places uuid[])
returns void language sql volatile security definer set search_path = public as $$
  insert into wish_seen (place_id, artist_id)
  select p.id, auth.uid() from wish_places p
   where auth.uid() is not null and p.published and p.id = any (p_places[1:20])
  on conflict do nothing;
$$;
revoke all on function public.wish_seen_mark(uuid[]) from public, anon;
grant execute on function public.wish_seen_mark(uuid[]) to authenticated;

-- ─── 3. Reviewed suggestions ──────────────────────────────────────────────
alter table public.wish_places add column if not exists reviewed boolean not null default false;

-- Artists still can't set it when they suggest a place.
drop policy if exists "Artists suggest places" on public.wish_places;
create policy "Artists suggest places" on public.wish_places
  for insert to authenticated
  with check (public.is_admin() or (found_by = (select auth.uid()) and not published and status = 'asks'
              and cafe_note is null and venue_id is null and admin_note is null and sort = 0 and not reviewed));

-- ─── 4. Reading ───────────────────────────────────────────────────────────
drop function if exists public.wish_feed();
create or replace function public.wish_feed()
returns table (id uuid, name text, district text, address text, photos text[], wall_m numeric, tags text[], hours text,
               on_wall_now text, website text, cafe_note text, cafe_note_at timestamptz, status text, sort int,
               found_by uuid, finder_name text, finder_username text, venue_id uuid, asks int, faces text[],
               asked boolean, my_works uuid[], skipped boolean, created_at timestamptz, kept boolean, keeps int)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.district, p.address, p.photos, p.wall_m, p.tags, p.hours, p.on_wall_now, p.website,
         p.cafe_note, p.cafe_note_at, p.status, p.sort, p.found_by, fp.full_name, fp.username, p.venue_id,
         (select count(*)::int from wish_asks a where a.place_id = p.id),
         array(select w.images[1] from wish_asks a join artworks w on w.id = a.artwork_ids[1]
                where a.place_id = p.id and cardinality(w.images) > 0
                  and coalesce(w.visibility_online, '') <> 'private'
                order by a.updated_at desc limit 3),
         exists (select 1 from wish_asks a where a.place_id = p.id and a.artist_id = auth.uid()),
         coalesce((select a.artwork_ids from wish_asks a where a.place_id = p.id and a.artist_id = auth.uid()), '{}'),
         false,
         p.created_at,
         exists (select 1 from wish_keeps k where k.place_id = p.id and k.artist_id = auth.uid()),
         (select count(*)::int from wish_keeps k where k.place_id = p.id)
    from wish_places p
    left join profiles fp on fp.id = p.found_by
   where p.published and auth.uid() is not null
   order by p.sort, p.created_at;
$$;
revoke all on function public.wish_feed() from public, anon;
grant execute on function public.wish_feed() to authenticated;

drop function if exists public.admin_wish_places();
create or replace function public.admin_wish_places()
returns table (id uuid, asks int, skips int, works int, last_ask timestamptz, keeps int, seen int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select p.id,
           (select count(*)::int from wish_asks a where a.place_id = p.id),
           (select count(*)::int from wish_skips s where s.place_id = p.id),
           (select coalesce(sum(cardinality(a.artwork_ids)), 0)::int from wish_asks a where a.place_id = p.id),
           (select max(a.updated_at) from wish_asks a where a.place_id = p.id),
           (select count(*)::int from wish_keeps k where k.place_id = p.id),
           (select count(*)::int from wish_seen s where s.place_id = p.id)
      from wish_places p;
end $$;
revoke all on function public.admin_wish_places() from public, anon;
grant execute on function public.admin_wish_places() to authenticated;

-- Works offered for one place: most asked-with first.
drop function if exists public.admin_wish_works(uuid);
create or replace function public.admin_wish_works(p_place uuid)
returns table (artwork_id uuid, title text, image text, medium text, width_cm numeric, height_cm numeric,
               price numeric, sale_method text, artist_name text, artist_username text, n int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select w.id, w.title, w.images[1], w.medium, w.width_cm, w.height_cm, w.price, w.sale_method,
           pr.full_name, pr.username, count(*)::int
      from wish_asks a
      cross join lateral unnest(a.artwork_ids) x(wid)
      join artworks w on w.id = x.wid
      left join profiles pr on pr.id = w.user_id
     where a.place_id = p_place
     group by w.id, pr.full_name, pr.username
     order by count(*) desc, max(a.updated_at) desc
     limit 120;
end $$;
revoke all on function public.admin_wish_works(uuid) from public, anon;
grant execute on function public.admin_wish_works(uuid) to authenticated;

-- A suggestion that turns out to be a place we already have: move its asks
-- and keeps over (an artist's newer ask wins), then delete the suggestion.
drop function if exists public.admin_wish_merge(uuid, uuid);
create or replace function public.admin_wish_merge(p_from uuid, p_into uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_from = p_into then raise exception 'Pick another place' using errcode = 'P0001'; end if;
  insert into wish_asks (place_id, artist_id, artwork_ids, created_at, updated_at)
  select p_into, a.artist_id, a.artwork_ids, a.created_at, a.updated_at from wish_asks a where a.place_id = p_from
  on conflict (place_id, artist_id) do nothing;
  insert into wish_keeps (place_id, artist_id, created_at)
  select p_into, k.artist_id, k.created_at from wish_keeps k where k.place_id = p_from
  on conflict do nothing;
  update wish_places t set found_by = coalesce(t.found_by, f.found_by)
    from wish_places f where f.id = p_from and t.id = p_into;
  delete from wish_places where id = p_from;
end $$;
revoke all on function public.admin_wish_merge(uuid, uuid) from public, anon;
grant execute on function public.admin_wish_merge(uuid, uuid) to authenticated;

-- ─── 5. The wall opens: askers and keepers hear first ─────────────────────
create or replace function public.wish_place_opened() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open' and old.status <> 'open' and new.published then
    insert into notifications (user_id, type, title, body, data)
    select who, 'wish_open', new.name || ' opened its wall',
           'You asked or kept it, so you see it first.',
           jsonb_build_object('place_id', new.id, 'href', '/dashboard/places/' || new.id)
      from (select a.artist_id as who from wish_asks a where a.place_id = new.id
            union
            select k.artist_id from wish_keeps k where k.place_id = new.id) t;
  end if;
  return new;
end $$;
