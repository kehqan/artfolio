-- Editions count down (Dec 2026 testers: "I sold one print of 20 and the
-- whole edition shows Sold"). A work with edition_total > 1 stays for sale
-- until every copy is paid; artworks.editions_sold says how many went.
-- Run AFTER 20261215_privacy.sql (this replaces its sale_completed()).
-- Safe to run more than once.

alter table public.artworks add column if not exists editions_sold integer not null default 0;
-- Visitors see "17 of 20 left" (artworks has column grants for anon).
grant select (editions_sold) on public.artworks to anon, authenticated;

-- How many copies are paid, from the sales already recorded.
update public.artworks a set editions_sold = s.n
from (select artwork_id, count(*)::int as n from public.sales
      where lower(coalesce(status, '')) = 'completed' and artwork_id is not null group by 1) s
where s.artwork_id = a.id and coalesce(a.edition_total, 0) > 1 and a.editions_sold is distinct from s.n;

-- An edition that still has copies left goes back on sale.
update public.artworks set status = 'available'
where coalesce(edition_total, 0) > 1 and lower(coalesce(status, '')) = 'sold' and editions_sold < edition_total;

-- What "paid" does to the work: one-off works are sold; an edition counts
-- one more copy and is sold only with its last one. Plus the certificate.
create or replace function public.sale_paid_effects(p_sale public.sales, p_artist uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_total int; v_sold int; v_num text;
begin
  select coalesce(edition_total, 0) into v_total from artworks where id = p_sale.artwork_id;
  if v_total > 1 then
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
declare v_artist uuid; v_total int; v_sold int;
begin
  if new.artwork_id is null then return new; end if;
  select user_id, coalesce(edition_total, 0) into v_artist, v_total from artworks where id = new.artwork_id;
  if v_artist is null or new.user_id is distinct from v_artist then return new; end if;

  if lower(coalesce(new.status, '')) = 'completed' and lower(coalesce(old.status, '')) is distinct from 'completed' then
    perform public.sale_paid_effects(new, v_artist);
    if new.confirmed_at is null then new.confirmed_at := now(); end if;
  elsif lower(coalesce(old.status, '')) = 'completed' and lower(coalesce(new.status, '')) <> 'completed' then
    delete from certificates where sale_id = new.id and issued_at > now() - interval '1 day';
    update certificates set revoked_at = now() where sale_id = new.id and revoked_at is null;
    if v_total > 1 then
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

-- A sale saved as paid straight away (Sales › "It's paid") gets the same:
-- until now only a change of status did, so it got no certificate. After
-- insert, because the certificate points at the sale row.
create or replace function public.sale_completed_on_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_artist uuid;
begin
  if new.artwork_id is null then return null; end if;
  select user_id into v_artist from artworks where id = new.artwork_id;
  if v_artist is null or new.user_id is distinct from v_artist then return null; end if;
  perform public.sale_paid_effects(new, v_artist);
  update sales set confirmed_at = now() where id = new.id and confirmed_at is null;
  return null;
end $$;

drop trigger if exists sales_completed_insert on public.sales;
create trigger sales_completed_insert after insert on public.sales
  for each row when (lower(coalesce(new.status, '')) = 'completed')
  execute function public.sale_completed_on_insert();
