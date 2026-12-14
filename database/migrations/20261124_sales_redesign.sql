-- Already run on the live database in November 2026. Added to the repository
-- in December 2026 so the database can be rebuilt and reviewed from here.

-- Sales redesign: link a sale to the collector who bought it, say where
-- it sold, and remember the deal it came from. Safe to run more than once.
-- Existing sales keep working: all three fields are optional.

alter table public.sales
  add column if not exists client_id uuid references public.clients(id) on delete set null,
  add column if not exists channel text,
  add column if not exists deal_id uuid references public.deals(id) on delete set null;

do $$ begin
  alter table public.sales add constraint sales_channel_check
    check (channel is null or channel in ('studio', 'venue', 'online', 'fair', 'other'));
exception when duplicate_object then null; end $$;

create index if not exists sales_client_id_idx on public.sales (client_id);
