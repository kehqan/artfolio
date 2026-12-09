-- Getting paid + certificates of authenticity (handoff P7, canvas K1-K10, C1-C4)
--
-- Artomango never touches the money and takes no cut. The artist lists the
-- ways they accept money (bank QR Platba, Revolut, PayPal.me, a Stripe
-- payment link, pay at the bar, cash). A buyer picks one, the work is
-- reserved for them for 48 hours, they pay the artist directly and tap
-- "I've paid". The artist taps "It arrived": the sale is completed, the work
-- is sold, and a numbered certificate (ART-2026-0001) is issued.
--
-- Run once in the Supabase SQL editor. Safe to run again.

-- ───────────── 1. The artist's ways to get paid ─────────────
create table if not exists public.payment_methods (
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('bank_qr', 'revolut', 'paypal', 'stripe', 'bar', 'cash')),
  enabled    boolean not null default true,
  position   smallint not null default 0,
  -- bank_qr: {account, bank_code} or {iban}; revolut: {revtag} or {url}; paypal: {me}; stripe: {url}
  config     jsonb not null default '{}'::jsonb check (pg_column_size(config) < 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.payment_methods enable row level security;
revoke all on public.payment_methods from anon;
drop policy if exists payment_methods_owner on public.payment_methods;
create policy payment_methods_owner on public.payment_methods
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────── 2. Reservations live on sales ─────────────
-- A reservation is a sale with status 'Pending' and a public code.
alter table public.sales add column if not exists public_code      text unique;
alter table public.sales add column if not exists vs               text;          -- variable symbol on QR Platba
alter table public.sales add column if not exists reserved_until   timestamptz;
alter table public.sales add column if not exists buyer_claimed_at timestamptz;   -- buyer tapped "I've paid"
alter table public.sales add column if not exists confirmed_at     timestamptz;   -- artist tapped "It arrived"
alter table public.sales add column if not exists label_code       text;          -- reserved from a wall label
create index if not exists sales_open_reservations on public.sales (artwork_id) where public_code is not null and status = 'Pending';

-- ───────────── 3. Certificates ─────────────
create sequence if not exists public.certificate_seq;
create table if not exists public.certificates (
  number        text primary key,                                  -- ART-2026-0001
  artwork_id    uuid not null references public.artworks (id) on delete cascade,
  sale_id       uuid unique references public.sales (id) on delete set null,
  artist_id     uuid not null references auth.users (id) on delete cascade,
  owner_email   text,                                              -- private: never returned publicly
  owner_display text,                                              -- "Tereza K."
  issued_at     timestamptz not null default now(),
  revoked_at    timestamptz
);
alter table public.certificates enable row level security;
revoke all on public.certificates from anon;
drop policy if exists certificates_artist on public.certificates;
create policy certificates_artist on public.certificates for select using (artist_id = auth.uid());

-- "Tereza Kovářová" -> "Tereza K."
create or replace function public.short_name(p text) returns text
language sql immutable as $$
  select case
    when coalesce(trim(p), '') = '' then null
    when position(' ' in trim(p)) = 0 then trim(p)
    else split_part(trim(p), ' ', 1) || ' ' || left(regexp_replace(trim(p), '^.*\s', ''), 1) || '.'
  end
$$;

-- When a sale becomes completed, the work is sold and a certificate is issued.
-- If it is put back within a day (Undo), the certificate goes away again.
create or replace function public.sale_completed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_artist uuid; v_num text;
begin
  if new.artwork_id is null then return new; end if;
  select user_id into v_artist from artworks where id = new.artwork_id;
  if v_artist is null then return new; end if;

  if lower(coalesce(new.status, '')) = 'completed' and lower(coalesce(old.status, '')) is distinct from 'completed' then
    update artworks set status = 'sold' where id = new.artwork_id;
    if new.confirmed_at is null then new.confirmed_at := now(); end if;
    if not exists (select 1 from certificates where sale_id = new.id) then
      v_num := 'ART-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('certificate_seq')::text, 4, '0');
      insert into certificates (number, artwork_id, sale_id, artist_id, owner_email, owner_display)
      values (v_num, new.artwork_id, new.id, v_artist, lower(nullif(trim(new.buyer_email), '')), short_name(new.buyer_name));
    end if;
  elsif lower(coalesce(old.status, '')) = 'completed' and lower(coalesce(new.status, '')) <> 'completed' then
    delete from certificates where sale_id = new.id and issued_at > now() - interval '1 day';
    update certificates set revoked_at = now() where sale_id = new.id and revoked_at is null;
    update artworks set status = case when new.public_code is not null and lower(new.status) = 'pending' then 'reserved' else 'available' end
      where id = new.artwork_id and status = 'sold';
    new.confirmed_at := null;
  elsif lower(coalesce(new.status, '')) = 'cancelled' and lower(coalesce(old.status, '')) = 'pending' and new.public_code is not null then
    update artworks set status = 'available' where id = new.artwork_id and status = 'reserved';
  end if;
  return new;
end $$;
drop trigger if exists sales_completed on public.sales;
create trigger sales_completed before update of status on public.sales
  for each row execute function public.sale_completed();

-- ───────────── 4. What a buyer may see and do (no account) ─────────────
-- How a work can be paid. Only safe fields; only works that are for sale.
create or replace function public.payment_options_for(p_work uuid)
returns table (kind text, "position" smallint, display jsonb, price numeric, currency text, title text, artist_name text)
language sql stable security definer set search_path = public as $$
  -- No account numbers or links here: those show only on the buyer's /pay page after reserving.
  select m.kind, m.position, '{}'::jsonb,
    a.price, upper(coalesce(a.currency, 'CZK')), a.title, p.full_name
  from artworks a
  join payment_methods m on m.user_id = a.user_id and m.enabled
  join profiles p on p.id = a.user_id
  where a.id = p_work and a.price is not null and a.price > 0
    and lower(coalesce(a.status, 'available')) in ('available', 'for_sale', 'on_wall')
    and not (m.kind = 'stripe' and coalesce((select b.url from artwork_buy_links b where b.artwork_id = p_work and b.url ilike 'https://buy.stripe.com/%'), m.config->>'url', '') = '')
  order by m.position, m.kind;
$$;
revoke all on function public.payment_options_for(uuid) from public;
grant execute on function public.payment_options_for(uuid) to anon, authenticated;

-- Reserve a work for 48 hours with one of the artist's methods.
create or replace function public.reserve_work(p_work uuid, p_method text, p_email text default null, p_name text default null, p_label text default null)
returns table (public_code text, vs text, reserved_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  a record; v_code text; v_vs text; v_until timestamptz := now() + interval '48 hours'; v_id uuid; v_email text := lower(nullif(trim(p_email), ''));
begin
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email doesn''t look right.' using errcode = 'P0001';
  end if;
  select w.id, w.user_id, w.title, w.price, upper(coalesce(w.currency, 'CZK')) as currency, w.status into a
    from artworks w where w.id = p_work for update;
  if a.id is null or a.price is null or lower(coalesce(a.status, 'available')) not in ('available', 'for_sale', 'on_wall') then
    raise exception 'Someone else just reserved this work, or it is no longer for sale.' using errcode = 'P0001', hint = 'not_available';
  end if;
  if not exists (select 1 from payment_methods m where m.user_id = a.user_id and m.kind = p_method and m.enabled) then
    raise exception 'The artist doesn''t take that way of paying.' using errcode = 'P0001';
  end if;
  if p_method = 'bar' and nullif(p_label, '') is null then
    raise exception 'Paying at the bar works from the label next to the work.' using errcode = 'P0001';
  end if;
  -- Keep it calm: a few open reservations per email per day, across Artomango.
  if v_email is not null and (select count(*) from sales s where s.buyer_email = v_email and s.public_code is not null and s.created_at > now() - interval '1 day') >= 5 then
    raise exception 'You''ve reserved a lot today. Pay for those first, or try again tomorrow.' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from sales s where s.public_code = v_code);
  end loop;

  insert into sales (user_id, seller_id, artwork_id, sale_price, currency, status, payment_method, buyer_email, buyer_name,
                     sale_date, public_code, reserved_until, label_code, notes)
  values (a.user_id, a.user_id, a.id, a.price, a.currency, 'Pending', p_method, v_email, nullif(trim(p_name), ''),
          current_date, v_code, v_until, nullif(p_label, ''), 'Reserved on Artomango')
  returning id, lpad((sale_number % 10000000000)::text, 10, '0') into v_id, v_vs;
  update sales set vs = v_vs where id = v_id;
  update artworks set status = 'reserved' where id = a.id;

  insert into notifications (user_id, type, title, body, data)
  values (a.user_id, 'sale_reserved', 'Someone reserved ' || a.title,
          'They chose ' || case p_method when 'bank_qr' then 'a bank transfer' when 'revolut' then 'Revolut' when 'paypal' then 'PayPal'
            when 'stripe' then 'your Stripe link' when 'bar' then 'paying at the bar' else 'cash' end || '. It''s held for 48 hours.',
          jsonb_build_object('sale_id', v_id, 'artwork_id', a.id, 'href', '/dashboard/sales'));

  return query select v_code, v_vs, v_until;
end $$;
revoke all on function public.reserve_work(uuid, text, text, text, text) from public;
grant execute on function public.reserve_work(uuid, text, text, text, text) to anon, authenticated;

-- The buyer's page /pay/[code]: everything they need, nothing private.
create or replace function public.reservation(p_code text)
returns table (status text, method text, price numeric, currency text, vs text, reserved_until timestamptz,
               buyer_claimed_at timestamptz, confirmed_at timestamptz, work_id uuid, title text, image text,
               artist_name text, artist_username text, display jsonb, certificate text, label_code text)
language sql stable security definer set search_path = public as $$
  select lower(s.status), s.payment_method, s.sale_price, upper(coalesce(s.currency, 'CZK')), s.vs, s.reserved_until,
         s.buyer_claimed_at, s.confirmed_at, a.id, a.title, a.images[1], p.full_name, p.username,
         case m.kind
           when 'bank_qr' then jsonb_build_object('account', m.config->>'account', 'bank_code', m.config->>'bank_code', 'iban', m.config->>'iban', 'name', p.full_name)
           when 'revolut' then jsonb_build_object('url', coalesce(nullif(m.config->>'url', ''), 'https://revolut.me/' || ltrim(m.config->>'revtag', '@')))
           when 'paypal'  then jsonb_build_object('me', m.config->>'me')
           when 'stripe'  then jsonb_build_object('url', coalesce((select b.url from artwork_buy_links b where b.artwork_id = a.id and b.url ilike 'https://buy.stripe.com/%'), m.config->>'url'))
           else '{}'::jsonb end,
         (select c.number from certificates c where c.sale_id = s.id and c.revoked_at is null),
         s.label_code
  from sales s
  join artworks a on a.id = s.artwork_id
  join profiles p on p.id = s.user_id
  left join payment_methods m on m.user_id = s.user_id and m.kind = s.payment_method
  where s.public_code = upper(trim(p_code));
$$;
revoke all on function public.reservation(text) from public;
grant execute on function public.reservation(text) to anon, authenticated;

-- "I've paid" (or "Cancel"), by the person holding the code.
create or replace function public.reservation_update(p_code text, p_action text)
returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select x.id, x.user_id, x.status, x.buyer_claimed_at, a.title into s
    from sales x join artworks a on a.id = x.artwork_id where x.public_code = upper(trim(p_code)) for update of x;
  if s.id is null or lower(s.status) <> 'pending' then
    raise exception 'This reservation is closed.' using errcode = 'P0001';
  end if;
  if p_action = 'paid' then
    if s.buyer_claimed_at is not null then return; end if;
    update sales set buyer_claimed_at = now(), reserved_until = greatest(reserved_until, now() + interval '7 days') where id = s.id;
    insert into notifications (user_id, type, title, body, data)
    values (s.user_id, 'sale_buyer_paid', 'They say they paid for ' || s.title,
            'Check that the money arrived, then tap It arrived. That makes it sold and issues the certificate.',
            jsonb_build_object('sale_id', s.id, 'href', '/dashboard/sales'));
  elsif p_action = 'cancel' then
    update sales set status = 'Cancelled' where id = s.id;
  else
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;
end $$;
revoke all on function public.reservation_update(text, text) from public;
grant execute on function public.reservation_update(text, text) to anon, authenticated;

-- Holds that nobody paid for go back on sale.
create or replace function public.release_expired_reservations() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with gone as (
    update sales set status = 'Cancelled'
     where public_code is not null and status = 'Pending' and buyer_claimed_at is null and reserved_until < now()
     returning id
  ) select count(*) into n from gone;
  return n;
end $$;
revoke all on function public.release_expired_reservations() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule('artomango-release-holds');
exception when others then null; end $$;
select cron.schedule('artomango-release-holds', '*/15 * * * *', 'select public.release_expired_reservations()');

-- Public check of a certificate: /c/[number].
create or replace function public.verify_certificate(p_number text)
returns table (number text, issued_at timestamptz, revoked_at timestamptz, owner_display text,
               work_id uuid, title text, year int, medium text, width_cm numeric, height_cm numeric, image text,
               artist_name text, artist_username text)
language sql stable security definer set search_path = public as $$
  select c.number, c.issued_at, c.revoked_at, c.owner_display,
         a.id, a.title, a.year, a.medium, a.width_cm, a.height_cm, a.images[1], p.full_name, p.username
  from certificates c
  join artworks a on a.id = c.artwork_id
  join profiles p on p.id = c.artist_id
  where c.number = upper(trim(p_number));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;
