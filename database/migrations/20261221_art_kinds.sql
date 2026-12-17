-- Every kind of art, not only paintings (round 2 testers, Dec 2026: a
-- ceramicist and a printmaker). Objects get a weight, a diameter for round
-- pieces and "a set of N". Prints get the edition the way printmakers sell
-- it: numbered or open, signed, artist's proofs (editions_sold already
-- counts what's sold, 20261216_editions.sql). Works added together can share
-- a series name. Safe to run more than once; every field is optional, so
-- existing works and the app before this has run keep working.

alter table public.artworks add column if not exists weight_kg    numeric;
alter table public.artworks add column if not exists diameter_cm  numeric;
alter table public.artworks add column if not exists set_of       integer;
alter table public.artworks add column if not exists print_signed boolean;
alter table public.artworks add column if not exists edition_open boolean not null default false;
alter table public.artworks add column if not exists edition_ap   integer;
alter table public.artworks add column if not exists series       text;

do $$ begin
  alter table public.artworks add constraint artworks_weight_ok   check (weight_kg is null or (weight_kg > 0 and weight_kg <= 20000));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.artworks add constraint artworks_diameter_ok check (diameter_cm is null or (diameter_cm > 0 and diameter_cm <= 5000));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.artworks add constraint artworks_set_ok      check (set_of is null or (set_of >= 2 and set_of <= 500));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.artworks add constraint artworks_ap_ok       check (edition_ap is null or (edition_ap >= 0 and edition_ap <= 100));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.artworks add constraint artworks_series_ok   check (series is null or char_length(series) <= 120);
exception when duplicate_object then null; end $$;

-- Visitors read artworks through column grants (20261215_privacy.sql):
-- the public work page and wall labels show these.
grant select (weight_kg, diameter_cm, set_of, print_signed, edition_open, edition_ap, series) on public.artworks to anon, authenticated;

-- Open editions: a sale counts one more copy and the print stays for sale.
-- Same as 20261216_editions.sql otherwise (keep the edition logic in any
-- later change to these two).
create or replace function public.sale_paid_effects(p_sale public.sales, p_artist uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_total int; v_sold int; v_num text; v_open boolean;
begin
  select coalesce(edition_total, 0), coalesce(edition_open, false) into v_total, v_open from artworks where id = p_sale.artwork_id;
  if v_open then
    -- An open edition is never sold out: count the copy, keep it for sale.
    select count(*) + 1 into v_sold from sales s
      where s.artwork_id = p_sale.artwork_id and s.id <> p_sale.id and lower(coalesce(s.status, '')) = 'completed';
    update artworks set editions_sold = v_sold, status = 'available' where id = p_sale.artwork_id;
  elsif v_total > 1 then
    select count(*) + 1 into v_sold from sales s
      where s.artwork_id = p_sale.artwork_id and s.id <> p_sale.id and lower(coalesce(s.status, '')) = 'completed';
    update artworks set editions_sold = v_sold, status = case when v_sold >= v_total then 'sold' else 'available' end
      where id = p_sale.artwork_id;
  else
    update artworks set status = 'sold' where id = p_sale.artwork_id;
  end if;
  if not exists (select 1 from certificates where sale_id = p_sale.id) then
    v_num := 'ART-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('certificate_seq')::text, 4, '0') || '-' || public.random_code(4);
    insert into certificates (number, artwork_id, sale_id, artist_id, owner_email, owner_display)
    values (v_num, p_sale.artwork_id, p_sale.id, p_artist, lower(nullif(trim(p_sale.buyer_email), '')), short_name(p_sale.buyer_name));
  end if;
end $$;
revoke all on function public.sale_paid_effects(public.sales, uuid) from public, anon, authenticated;

create or replace function public.sale_completed()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_artist uuid; v_total int; v_sold int; v_open boolean;
begin
  if new.artwork_id is null then return new; end if;
  select user_id, coalesce(edition_total, 0), coalesce(edition_open, false) into v_artist, v_total, v_open from artworks where id = new.artwork_id;
  if v_artist is null or new.user_id is distinct from v_artist then return new; end if;

  if lower(coalesce(new.status, '')) = 'completed' and lower(coalesce(old.status, '')) is distinct from 'completed' then
    perform public.sale_paid_effects(new, v_artist);
    if new.confirmed_at is null then new.confirmed_at := now(); end if;
  elsif lower(coalesce(old.status, '')) = 'completed' and lower(coalesce(new.status, '')) <> 'completed' then
    delete from certificates where sale_id = new.id and issued_at > now() - interval '1 day';
    update certificates set revoked_at = now() where sale_id = new.id and revoked_at is null;
    if v_total > 1 or v_open then
      select count(*) into v_sold from sales s
        where s.artwork_id = new.artwork_id and s.id <> new.id and lower(coalesce(s.status, '')) = 'completed';
      update artworks set editions_sold = v_sold where id = new.artwork_id;
    end if;
    update artworks set status = case when new.public_code is not null and lower(new.status) = 'pending' then 'reserved' else 'available' end
      where id = new.artwork_id and status = 'sold';
    new.confirmed_at := null;
  elsif lower(coalesce(new.status, '')) = 'cancelled' and lower(coalesce(old.status, '')) = 'pending' and new.public_code is not null then
    update artworks set status = 'available' where id = new.artwork_id and status = 'reserved';
  end if;
  return new;
end $$;

