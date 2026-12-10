-- Promote: where an artist showed a work, and what came of it.
--
-- 1. promotions: one row per thing the artist did for a work (an Instagram
--    post, a market stall, a poster...). Shares from Artomango add a row by
--    themselves. Each row has its own short link /p/CODE (and QR).
-- 2. promo_visits: one row per visit through that link. Only the promotion
--    and the hour are stored, nothing about the person.
-- 3. work_journey(): the numbers for the artist's Promote page.
-- 4. artworks.show_journey + public_journey(): if the artist turns it on,
--    the public work page lists the places and months (no numbers, no names).
--
-- Safe to run more than once.

-- ─── 1. Promotions ────────────────────────────────────────────────────────
create or replace function public.new_promo_code() returns text
language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.promotions where code = c);
  end loop;
  return c;
end;
$$;

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  artwork_id uuid not null references public.artworks (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('instagram', 'story', 'popup', 'exhibition', 'poster', 'newsletter', 'website', 'message', 'other')),
  -- 'share' when it was made by sharing from Artomango.
  source text not null default 'manual' check (source in ('manual', 'share')),
  happened_on date not null default current_date,
  ends_on date,
  place text check (char_length(place) <= 120),
  photo_url text check (char_length(photo_url) <= 600 and photo_url ~ '^https://'),
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= happened_on)
);

alter table public.promotions alter column code set default public.new_promo_code();

create index if not exists promotions_artwork_idx on public.promotions (artwork_id, happened_on desc);
create index if not exists promotions_user_idx on public.promotions (user_id);

alter table public.promotions enable row level security;
revoke all on public.promotions from anon;
grant select, insert, update, delete on public.promotions to authenticated;

drop policy if exists "Artists manage promotions of their works" on public.promotions;
create policy "Artists manage promotions of their works" on public.promotions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.artworks a where a.id = promotions.artwork_id and a.user_id = (select auth.uid()))
  );

-- ─── 2. Visits through a promotion's link ─────────────────────────────────
create table if not exists public.promo_visits (
  id bigint generated always as identity primary key,
  promotion_id uuid not null references public.promotions (id) on delete cascade,
  artwork_id uuid not null references public.artworks (id) on delete cascade,
  hour timestamptz not null default date_trunc('hour', now())
);

create index if not exists promo_visits_promo_idx on public.promo_visits (promotion_id, hour);
create index if not exists promo_visits_artwork_idx on public.promo_visits (artwork_id, hour);

alter table public.promo_visits enable row level security;
revoke all on public.promo_visits from anon;
grant select on public.promo_visits to authenticated;

drop policy if exists "Artists see visits to their works" on public.promo_visits;
create policy "Artists see visits to their works" on public.promo_visits
  for select to authenticated
  using (exists (select 1 from public.artworks a where a.id = promo_visits.artwork_id and a.user_id = (select auth.uid())));

-- Someone opened a promotion's link: count it and say where to send them.
-- Returns { "username": ..., "artwork": ... } or null for an unknown code.
create or replace function public.promo_go(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  p public.promotions;
  u text;
begin
  select * into p from public.promotions where code = upper(left(coalesce(p_code, ''), 12));
  if p.id is null then return null; end if;
  -- A brake on someone opening the link again and again to inflate the numbers.
  if (select count(*) from public.promo_visits where promotion_id = p.id and hour = date_trunc('hour', now())) < 300 then
    insert into public.promo_visits (promotion_id, artwork_id) values (p.id, p.artwork_id);
  end if;
  select pr.username into u from public.artworks a join public.profiles pr on pr.id = a.user_id where a.id = p.artwork_id;
  return jsonb_build_object('username', u, 'artwork', p.artwork_id);
end;
$$;

revoke all on function public.promo_go(text) from public;
grant execute on function public.promo_go(text) to anon, authenticated;

-- ─── 3. The Promote page's numbers (artist only) ──────────────────────────
-- Visits per promotion, scans per wall label, and visits per week (both
-- kinds together) for the last 6 weeks, Monday-based, Prague time.
create or replace function public.work_journey(p_artwork uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  res jsonb;
begin
  if not exists (select 1 from public.artworks where id = p_artwork and user_id = me) then return null; end if;
  select jsonb_build_object(
    'promos', coalesce((select jsonb_object_agg(promotion_id, n) from (
        select promotion_id, count(*) n from public.promo_visits where artwork_id = p_artwork group by promotion_id) x), '{}'::jsonb),
    'labels', coalesce((select jsonb_object_agg(label_id, n) from (
        select label_id, count(*) n from public.label_scans where artwork_id = p_artwork and action = 'scan' group by label_id) x), '{}'::jsonb),
    'weeks', coalesce((select jsonb_object_agg(wk, n) from (
        select to_char(date_trunc('week', hour at time zone 'Europe/Prague'), 'YYYY-MM-DD') wk, count(*) n from (
          select hour from public.promo_visits where artwork_id = p_artwork and hour > now() - interval '43 days'
          union all
          select hour from public.label_scans where artwork_id = p_artwork and action = 'scan' and hour > now() - interval '43 days'
        ) h group by 1) x), '{}'::jsonb)
  ) into res;
  return res;
end;
$$;

revoke all on function public.work_journey(uuid) from public;
grant execute on function public.work_journey(uuid) to authenticated;

-- Seen-times for many works at once (the Works list), artist only.
create or replace function public.works_seen(p_artwork_ids uuid[])
returns table (artwork_id uuid, seen bigint, things bigint, last_on date)
language sql stable security definer set search_path = public as $$
  select a.id,
    (select count(*) from public.promo_visits v where v.artwork_id = a.id)
      + (select count(*) from public.label_scans s where s.artwork_id = a.id and s.action = 'scan'),
    (select count(*) from public.promotions p where p.artwork_id = a.id)
      + (select count(*) from public.wall_labels l where l.artwork_id = a.id),
    (select max(p.happened_on) from public.promotions p where p.artwork_id = a.id)
  from public.artworks a
  where a.id = any(p_artwork_ids[1:500]) and a.user_id = auth.uid();
$$;

revoke all on function public.works_seen(uuid[]) from public;
grant execute on function public.works_seen(uuid[]) to authenticated;

-- ─── 4. The public journey (opt in) ───────────────────────────────────────
alter table public.artworks add column if not exists show_journey boolean not null default false;

-- Places and dates only. Online things (posts, messages, websites) are left
-- out: buyers care where they could have seen the work in person.
create or replace function public.public_journey(p_artwork uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when a.show_journey then coalesce((
    select jsonb_agg(j order by j->>'from' desc) from (
      select jsonb_build_object('place', p.place, 'kind', p.kind, 'from', p.happened_on, 'to', p.ends_on, 'photo', p.photo_url) j
      from public.promotions p
      where p.artwork_id = a.id and p.place is not null and p.kind in ('popup', 'exhibition', 'poster', 'other')
      union all
      select jsonb_build_object('place', l.place_name, 'city', l.place_city, 'kind', 'wall',
                                'from', coalesce(l.starts_on, l.created_at::date), 'to', l.ends_on, 'photo', null)
      from public.wall_labels l
      where l.artwork_id = a.id and l.place_name is not null
    ) x), '[]'::jsonb) else '[]'::jsonb end
  from public.artworks a where a.id = p_artwork;
$$;

revoke all on function public.public_journey(uuid) from public;
grant execute on function public.public_journey(uuid) to anon, authenticated;
