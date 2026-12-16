-- The admin panel (Dec 2026): People, Works, Open calls.
-- Run once in the Supabase SQL editor, after the app change that ships
-- with it is merged. Safe to run more than once.
--
--   1. Admins can hide a work from everyone else (take-downs, reports).
--      The artist still sees it, with the note saying why.
--   2. admin_people(): everyone with their email, last sign-in, works, deals,
--      sales and labels,
--      for the People list and a person's page. Admins only.


-- ───────────────────────── 1. Hidden by Artomango ─────────────────────────

alter table public.artworks add column if not exists hidden_by_admin timestamptz;
alter table public.artworks add column if not exists hidden_note text check (char_length(hidden_note) <= 600);

-- Visitors read artworks through column grants (20261215_privacy.sql):
-- new columns must be granted to them, or select * fails.
grant select (hidden_by_admin, hidden_note) on public.artworks to anon;

-- Only an admin can hide, unhide or change the note. The artist's own
-- edits leave both as they were.
create or replace function public.artworks_guard_hidden()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.hidden_by_admin := null;
    new.hidden_note := null;
  else
    new.hidden_by_admin := old.hidden_by_admin;
    new.hidden_note := old.hidden_note;
  end if;
  return new;
end $$;

drop trigger if exists artworks_guard_hidden on public.artworks;
create trigger artworks_guard_hidden
  before insert or update on public.artworks
  for each row execute function public.artworks_guard_hidden();

-- Same rules as before (20261214_audit_fixes.sql), plus: a hidden work is
-- seen only by its artist, admins and the people in a deal or agreement
-- that includes it.
drop policy if exists "artworks_select" on public.artworks;
create policy "artworks_select" on public.artworks for select
  using (
    (visibility_online is distinct from 'private' and hidden_by_admin is null)
    or user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.deals d
                where artworks.id = any (d.artwork_ids)
                  and (select auth.uid()) in (d.artist_id, d.venue_id))
    or exists (select 1 from public.contract_artworks ca join public.contracts c on c.id = ca.contract_id
                where ca.artwork_id = artworks.id
                  and (select auth.uid()) in (c.initiator_id, c.counterparty_id))
  );

create index if not exists artworks_hidden_idx on public.artworks (hidden_by_admin) where hidden_by_admin is not null;


-- ───────────────────────── 2. People ─────────────────────────

drop function if exists public.admin_people(uuid);
create or replace function public.admin_people(p_id uuid default null)
returns table (
  id uuid, full_name text, username text, role text, avatar_url text, location text,
  created_at timestamptz, email text, last_sign_in_at timestamptz,
  works bigint, hidden_works bigint, deals bigint, signed_deals bigint, sales bigint, labels bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select p.id, p.full_name, p.username, p.role, p.avatar_url, p.location,
           p.created_at, coalesce(u.email, p.email)::text, u.last_sign_in_at,
           (select count(*) from artworks a where a.user_id = p.id),
           (select count(*) from artworks a where a.user_id = p.id and a.hidden_by_admin is not null),
           (select count(*) from deals d where p.id in (d.artist_id, d.venue_id)),
           (select count(*) from deals d where p.id in (d.artist_id, d.venue_id) and d.status = 'signed'),
           (select count(*) from sales s where s.user_id = p.id),
           (select count(*) from wall_labels l where l.created_by = p.id)
      from profiles p
      left join auth.users u on u.id = p.id
     where p_id is null or p.id = p_id
     order by p.created_at desc;
end $$;
revoke all on function public.admin_people(uuid) from public, anon;
grant execute on function public.admin_people(uuid) to authenticated;


-- ───────────────────────── Checks ─────────────────────────
-- Expect: hidden_columns = 2, guard = 1, people_fn = 1.
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'artworks' and column_name in ('hidden_by_admin', 'hidden_note')) as hidden_columns,
  (select count(*) from pg_trigger where tgname = 'artworks_guard_hidden') as guard,
  (select count(*) from pg_proc where proname = 'admin_people') as people_fn;
