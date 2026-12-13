-- Places to ask: artists ask cafés for a wall before the cafés join.
--
-- 1. wish_places: places we would love to bring in (admin adds them; artists
--    can suggest one, which waits for the admin). Each has a 3-step status:
--    asks (artists ask) -> talking (we talk to them) -> open (wall is open).
-- 2. wish_asks: one row per artist per place, with the works they asked with.
-- 3. wish_skips: "Not for me", so the deck doesn't show it again.
-- 4. Functions: wish_feed (places + counts for the signed-in artist),
--    wish_wall (the works artists asked with), wish_pitch (public page for
--    the café: count + works), admin_wish_places (admin list with counts).
-- 5. When a place's status turns to "open", everyone who asked gets a
--    notification first.
-- 6. Ten sample Prague places (published, status asks) to start with.
--
-- Safe to run more than once.

-- ─── 1. Places ────────────────────────────────────────────────────────────
create table if not exists public.wish_places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  district text check (char_length(district) <= 60),
  address text check (char_length(address) <= 200),
  photos text[] not null default '{}' check (cardinality(photos) <= 8),
  wall_m numeric(4,1) check (wall_m is null or (wall_m > 0 and wall_m <= 50)),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  hours text check (char_length(hours) <= 80),
  on_wall_now text check (char_length(on_wall_now) <= 120),
  website text check (website is null or (char_length(website) <= 300 and website ~ '^https?://')),
  cafe_note text check (char_length(cafe_note) <= 280),
  cafe_note_at timestamptz,
  status text not null default 'asks' check (status in ('asks', 'talking', 'open')),
  published boolean not null default false,
  found_by uuid references auth.users (id) on delete set null,
  venue_id uuid references auth.users (id) on delete set null,
  sort int not null default 0,
  admin_note text check (char_length(admin_note) <= 1000),
  opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists wish_places_pub_idx on public.wish_places (published, status, sort);

alter table public.wish_places enable row level security;
revoke all on public.wish_places from anon;
grant select, insert, update, delete on public.wish_places to authenticated;

drop policy if exists "Everyone signed in sees published places" on public.wish_places;
create policy "Everyone signed in sees published places" on public.wish_places
  for select to authenticated
  using (published or found_by = (select auth.uid()) or public.is_admin());

-- Artists may suggest a place: it waits unpublished, with no status, note or venue.
drop policy if exists "Artists suggest places" on public.wish_places;
create policy "Artists suggest places" on public.wish_places
  for insert to authenticated
  with check (public.is_admin() or (found_by = (select auth.uid()) and not published and status = 'asks'
              and cafe_note is null and venue_id is null and admin_note is null and sort = 0));

drop policy if exists "Admins manage places" on public.wish_places;
create policy "Admins manage places" on public.wish_places
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "Admins delete places" on public.wish_places;
create policy "Admins delete places" on public.wish_places
  for delete to authenticated using (public.is_admin());

drop trigger if exists rate_guard on public.wish_places;
create trigger rate_guard before insert on public.wish_places
  for each row execute function public.rate_guard('wish_place', '3', '10', '20');

create or replace function public.wish_places_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if new.cafe_note is distinct from old.cafe_note then new.cafe_note_at := case when new.cafe_note is null then null else now() end; end if;
  if new.status = 'open' and old.status <> 'open' then new.opened_at := now(); end if;
  return new;
end $$;
drop trigger if exists wish_places_touch on public.wish_places;
create trigger wish_places_touch before update on public.wish_places
  for each row execute function public.wish_places_touch();

-- ─── 2. Asks ──────────────────────────────────────────────────────────────
create table if not exists public.wish_asks (
  place_id uuid not null references public.wish_places (id) on delete cascade,
  artist_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  artwork_ids uuid[] not null default '{}' check (cardinality(artwork_ids) <= 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (place_id, artist_id)
);
create index if not exists wish_asks_artist_idx on public.wish_asks (artist_id, updated_at desc);

alter table public.wish_asks enable row level security;
revoke all on public.wish_asks from anon;
grant select, insert, update, delete on public.wish_asks to authenticated;

drop policy if exists "Artists see their asks" on public.wish_asks;
create policy "Artists see their asks" on public.wish_asks
  for select to authenticated using (artist_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Artists ask" on public.wish_asks;
create policy "Artists ask" on public.wish_asks
  for insert to authenticated
  with check (artist_id = (select auth.uid())
    and exists (select 1 from public.wish_places p where p.id = place_id and p.published));
drop policy if exists "Artists change their asks" on public.wish_asks;
create policy "Artists change their asks" on public.wish_asks
  for update to authenticated using (artist_id = (select auth.uid())) with check (artist_id = (select auth.uid()));
drop policy if exists "Artists take back asks" on public.wish_asks;
create policy "Artists take back asks" on public.wish_asks
  for delete to authenticated using (artist_id = (select auth.uid()) or public.is_admin());

-- Only your own works can go into an ask.
create or replace function public.wish_asks_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if exists (select 1 from unnest(new.artwork_ids) w
             where not exists (select 1 from artworks a where a.id = w and a.user_id = new.artist_id)) then
    raise exception 'Only your own works can go into an ask.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists wish_asks_check on public.wish_asks;
create trigger wish_asks_check before insert or update on public.wish_asks
  for each row execute function public.wish_asks_check();

drop trigger if exists rate_guard on public.wish_asks;
create trigger rate_guard before insert on public.wish_asks
  for each row execute function public.rate_guard('wish_ask', '30', '200', '500');

-- ─── 3. Not for me ────────────────────────────────────────────────────────
create table if not exists public.wish_skips (
  place_id uuid not null references public.wish_places (id) on delete cascade,
  artist_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, artist_id)
);
alter table public.wish_skips enable row level security;
revoke all on public.wish_skips from anon;
grant select, insert, delete on public.wish_skips to authenticated;
drop policy if exists "Artists keep their skips" on public.wish_skips;
create policy "Artists keep their skips" on public.wish_skips
  for all to authenticated
  using (artist_id = (select auth.uid()) or public.is_admin())
  with check (artist_id = (select auth.uid()));

-- ─── 4. Reading ───────────────────────────────────────────────────────────
-- Published places with counts and what the signed-in artist did.
drop function if exists public.wish_feed();
create or replace function public.wish_feed()
returns table (id uuid, name text, district text, address text, photos text[], wall_m numeric, tags text[], hours text,
               on_wall_now text, website text, cafe_note text, cafe_note_at timestamptz, status text, sort int,
               found_by uuid, finder_name text, finder_username text, venue_id uuid, asks int, faces text[],
               asked boolean, my_works uuid[], skipped boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.district, p.address, p.photos, p.wall_m, p.tags, p.hours, p.on_wall_now, p.website,
         p.cafe_note, p.cafe_note_at, p.status, p.sort, p.found_by, fp.full_name, fp.username, p.venue_id,
         (select count(*)::int from wish_asks a where a.place_id = p.id),
         -- Three small pictures for the "who asked" stack: a work each artist asked with.
         array(select w.images[1] from wish_asks a join artworks w on w.id = a.artwork_ids[1]
                where a.place_id = p.id and cardinality(w.images) > 0 order by a.updated_at desc limit 3),
         exists (select 1 from wish_asks a where a.place_id = p.id and a.artist_id = auth.uid()),
         coalesce((select a.artwork_ids from wish_asks a where a.place_id = p.id and a.artist_id = auth.uid()), '{}'),
         exists (select 1 from wish_skips s where s.place_id = p.id and s.artist_id = auth.uid()),
         p.created_at
    from wish_places p
    left join profiles fp on fp.id = p.found_by
   where p.published and auth.uid() is not null
   order by p.sort, p.created_at;
$$;
revoke all on function public.wish_feed() from public, anon;
grant execute on function public.wish_feed() to authenticated;

-- The wish wall: works artists asked with, newest first.
drop function if exists public.wish_wall(uuid);
create or replace function public.wish_wall(p_place uuid)
returns table (artwork_id uuid, title text, image text, artist_name text, artist_username text, mine boolean)
language sql stable security definer set search_path = public as $$
  select w.id, w.title, w.images[1], pr.full_name, pr.username, a.artist_id = auth.uid()
    from wish_asks a
    join wish_places p on p.id = a.place_id and (p.published or public.is_admin())
    cross join lateral unnest(a.artwork_ids) with ordinality as x(wid, n)
    join artworks w on w.id = x.wid and cardinality(w.images) > 0
    left join profiles pr on pr.id = a.artist_id
   where a.place_id = p_place and auth.uid() is not null
   order by (a.artist_id = auth.uid()) desc, a.updated_at desc, x.n
   limit 60;
$$;
revoke all on function public.wish_wall(uuid) from public, anon;
grant execute on function public.wish_wall(uuid) to authenticated;

-- The page we show the café (/wish/<id>): no names, no emails. Anyone with the link.
drop function if exists public.wish_pitch(uuid);
create or replace function public.wish_pitch(p_place uuid)
returns table (name text, district text, photo text, status text, asks int, works int, images text[], districts jsonb)
language sql stable security definer set search_path = public as $$
  select p.name, p.district, p.photos[1], p.status,
         (select count(*)::int from wish_asks a where a.place_id = p.id),
         (select coalesce(sum(cardinality(a.artwork_ids)), 0)::int from wish_asks a where a.place_id = p.id),
         array(select w.images[1] from wish_asks a cross join lateral unnest(a.artwork_ids) x(wid)
                join artworks w on w.id = x.wid and cardinality(w.images) > 0
               where a.place_id = p.id order by a.updated_at desc limit 12),
         coalesce((select jsonb_agg(jsonb_build_object('name', d, 'n', n) order by n desc)
                     from (select coalesce(nullif(btrim(pr.location), ''), 'Prague') d, count(*)::int n
                             from wish_asks a join profiles pr on pr.id = a.artist_id
                            where a.place_id = p.id group by 1 order by 2 desc limit 4) t), '[]'::jsonb)
    from wish_places p
   where p.id = p_place and p.published;
$$;
revoke all on function public.wish_pitch(uuid) from public;
grant execute on function public.wish_pitch(uuid) to anon, authenticated;

-- Admin list: every place with its counts.
drop function if exists public.admin_wish_places();
create or replace function public.admin_wish_places()
returns table (id uuid, asks int, skips int, works int, last_ask timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select p.id,
           (select count(*)::int from wish_asks a where a.place_id = p.id),
           (select count(*)::int from wish_skips s where s.place_id = p.id),
           (select coalesce(sum(cardinality(a.artwork_ids)), 0)::int from wish_asks a where a.place_id = p.id),
           (select max(a.updated_at) from wish_asks a where a.place_id = p.id)
      from wish_places p;
end $$;
revoke all on function public.admin_wish_places() from public, anon;
grant execute on function public.admin_wish_places() to authenticated;

-- ─── 5. The wall opens: everyone who asked hears first ────────────────────
create or replace function public.wish_place_opened() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'open' and old.status <> 'open' and new.published then
    insert into notifications (user_id, type, title, body, data)
    select a.artist_id, 'wish_open', new.name || ' opened its wall',
           'You asked, so you see it first.',
           jsonb_build_object('place_id', new.id, 'href', '/dashboard/places/' || new.id)
      from wish_asks a where a.place_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists wish_place_opened on public.wish_places;
create trigger wish_place_opened after update on public.wish_places
  for each row execute function public.wish_place_opened();

-- ─── 6. Ten sample Prague places to start with ────────────────────────────
-- Real, well-loved Prague cafés. No photos, notes or addresses yet: add them
-- in Admin › Places. Asks start at zero.
insert into public.wish_places (name, district, tags, sort, published, status)
select v.name, v.district, v.tags, v.sort, true, 'asks'
  from (values
    ('Café Lounge',              'Praha 1', array['Coffee', 'Breakfast'],      10),
    ('Místo',                    'Praha 7', array['Coffee', 'Big windows'],    20),
    ('Café Letka',               'Praha 7', array['Coffee', 'Cake'],           30),
    ('Kavárna co hledá jméno',   'Praha 5', array['Coffee', 'Courtyard'],      40),
    ('Můj šálek kávy',           'Praha 8', array['Coffee', 'Brunch'],         50),
    ('EMA espresso bar',         'Praha 1', array['Espresso', 'High ceiling'], 60),
    ('Café Neustadt',            'Praha 2', array['Coffee', 'Historic hall'],  70),
    ('Vnitroblock',              'Praha 7', array['Coffee', 'Big space'],      80),
    ('Café Jedna',               'Praha 7', array['Coffee', 'In a gallery'],   90),
    ('Kavárna Liberál',          'Praha 7', array['Coffee', 'Old Prague'],    100)
  ) as v(name, district, tags, sort)
 where not exists (select 1 from public.wish_places p where p.name = v.name);
