-- Admin needs a second step (2026-12-19).
--
-- 1. is_admin() is only true when the admin signed in with a code from an
--    authenticator app (Supabase MFA, aal2) in the last 12 hours. Every admin
--    rule in the database goes through is_admin(), so a stolen password or a
--    stolen 12-hour-old session no longer opens any admin power.
-- 2. admin_log keeps a record of every change an admin makes to other
--    people's things. Nobody can edit or delete it from the app.
--
-- Run after 20261218_admin_panel.sql. Before running: open /admin once and set
-- up the authenticator app (the page asks for it). If the phone is ever lost,
-- run in the SQL editor:
--   delete from auth.mfa_factors where user_id = (select id from public.profiles where username = 'keo');
-- then sign in again and set up a new app.

-- 1. Admin only with a fresh second step ------------------------------------
create or replace function public.admin_mfa_fresh()
returns boolean language sql stable set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (
       select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) m
       where m ->> 'method' = 'totp'
         and (m ->> 'timestamp') ~ '^[0-9]+$'
         and to_timestamp((m ->> 'timestamp')::bigint) > now() - interval '12 hours'
     );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.admin_mfa_fresh()
     and exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 2. Admin log ---------------------------------------------------------------
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid,
  action text not null,          -- insert | update | delete
  target text not null,          -- table name
  target_id text,
  changed jsonb                  -- for updates: the new values of changed columns
);
create index if not exists admin_log_at_idx on public.admin_log (at desc);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
grant select on public.admin_log to authenticated;
drop policy if exists admin_log_select on public.admin_log;
create policy admin_log_select on public.admin_log for select to authenticated using (public.is_admin());

create or replace function public.admin_log_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  owner text;
  diff jsonb;
begin
  if not public.is_admin() then return null; end if;
  -- An admin's own works and own profile are not admin actions.
  owner := case tg_table_name when 'artworks' then r ->> 'user_id' when 'profiles' then r ->> 'id' end;
  if owner is not null and owner = auth.uid()::text then return null; end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, n -> k) into diff
    from jsonb_object_keys(n) k
    where (o -> k) is distinct from (n -> k) and k not in ('updated_at');
    if diff is null then return null; end if;
    -- Keep the log small: long texts are cut.
    select jsonb_object_agg(k, case when jsonb_typeof(v) = 'string' and length(v #>> '{}') > 200
                                    then to_jsonb(left(v #>> '{}', 200) || '…') else v end)
      into diff from jsonb_each(diff) as e(k, v);
  end if;
  insert into public.admin_log (admin_id, action, target, target_id, changed)
  values (auth.uid(), lower(tg_op), tg_table_name, coalesce(r ->> 'id', r ->> 'key'), diff);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['artworks','profiles','open_calls','site_content','campaign_slides','content_reports','wish_places'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_admin_log on public.%I', t);
      execute format('create trigger zz_admin_log after insert or update or delete on public.%I
                      for each row execute function public.admin_log_row()', t);
    end if;
  end loop;
end $$;

-- Check: should show is_admin = false here (the SQL editor has no sign-in),
-- and one trigger per table above.
select public.is_admin() as is_admin_in_sql_editor,
       (select count(*) from pg_trigger where tgname = 'zz_admin_log') as log_triggers;
