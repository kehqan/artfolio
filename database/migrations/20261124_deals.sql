-- Already run on the live database in November 2026. Added to the repository
-- in December 2026 so the database can be rebuilt and reviewed from here.
-- Don't run this again on its own: 20261214_audit_fixes.sql replaces
-- deals_guard with a stricter version, and this file would undo that.

-- Artomango: deals (one journey from offer to signed agreement)
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- A deal is created when an artist offers works to a venue, or a venue
-- requests works from an artist. It moves through:
--   sent -> interested -> agreement_sent -> signed
-- or ends as declined (by the person who received it) or withdrawn
-- (by the person who started it).

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  artist_id uuid not null references auth.users (id) on delete cascade,
  venue_id uuid not null references auth.users (id) on delete cascade,
  started_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pool_request_id uuid references public.pool_requests (id) on delete set null,
  artwork_ids uuid[] not null default '{}',
  note text check (char_length(note) <= 2000),
  terms jsonb,
  status text not null default 'sent'
    check (status in ('sent', 'interested', 'declined', 'withdrawn', 'agreement_sent', 'signed')),
  conversation_id uuid references public.conversations (id) on delete set null,
  contract_id uuid references public.contracts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (artist_id <> venue_id),
  check (started_by in (artist_id, venue_id)),
  check (cardinality(artwork_ids) between 1 and 6)
);

create index if not exists deals_artist_idx on public.deals (artist_id);
create index if not exists deals_venue_idx on public.deals (venue_id);
create index if not exists deals_pool_request_idx on public.deals (pool_request_id) where pool_request_id is not null;

alter table public.deals enable row level security;

drop policy if exists "People in a deal can see it" on public.deals;
create policy "People in a deal can see it" on public.deals
  for select to authenticated using (auth.uid() in (artist_id, venue_id));

drop policy if exists "Start a deal you are part of" on public.deals;
create policy "Start a deal you are part of" on public.deals
  for insert to authenticated with check (started_by = auth.uid() and auth.uid() in (artist_id, venue_id) and status = 'sent');

drop policy if exists "People in a deal can update it" on public.deals;
create policy "People in a deal can update it" on public.deals
  for update to authenticated using (auth.uid() in (artist_id, venue_id)) with check (auth.uid() in (artist_id, venue_id));

-- Keep who's who fixed and only allow the right person to make each move.
create or replace function public.deals_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.artist_id <> old.artist_id or new.venue_id <> old.venue_id
     or new.started_by <> old.started_by or new.created_at <> old.created_at then
    raise exception 'These details of a deal cannot change';
  end if;
  if new.status <> old.status then
    if new.status in ('interested', 'declined') and (old.status <> 'sent' or auth.uid() = old.started_by) then
      raise exception 'Only the person who received it can answer';
    elsif new.status = 'withdrawn' and (old.status not in ('sent', 'interested') or auth.uid() <> old.started_by) then
      raise exception 'Only the person who started it can withdraw';
    elsif new.status = 'agreement_sent' and old.status not in ('interested', 'agreement_sent') then
      raise exception 'Send an agreement after someone is interested';
    elsif new.status = 'signed' and (old.status <> 'agreement_sent' or new.contract_id is null
      or not exists (select 1 from contracts c where c.id = new.contract_id and c.executed_at is not null)) then
      raise exception 'A deal is done when its agreement is signed by both';
    elsif new.status = 'sent' then
      raise exception 'A deal cannot go back to sent';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists deals_guard on public.deals;
create trigger deals_guard before update on public.deals
  for each row execute function public.deals_guard();
