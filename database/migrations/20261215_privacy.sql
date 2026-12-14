-- Audit fixes, part 4: privacy (Dec 2026).
-- Run once in the Supabase SQL editor, after the app change that ships
-- with it is merged. Safe to run more than once.
--
--   1. Reservation codes: 10 characters instead of 6 (older codes keep working)
--   2. Certificate numbers get a short random ending (ART-2026-0042-K7QM),
--      and the public check shows the owner's name only for those
--   3. Visitors without an account no longer see old contact emails
--      (pool_requests, artists, venues) or map coordinates (profiles,
--      artworks). Signed-in screens are unchanged.
--
-- KEEP IN MIND: like profiles.email (20261127_security_audit.sql), these
-- tables now use column-level read grants for visitors. A NEW column on
-- artworks, pool_requests, artists or venues that visitors should see must
-- be granted to anon too: re-run section 3 after adding it.


-- ───────────────────────── Helper ─────────────────────────
-- Random code from letters and digits that are hard to mix up (no 0/O, 1/I/L).
create or replace function public.random_code(p_len int)
returns text language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', (get_byte(b, i) % 31) + 1, 1), '' order by i)
  from (select gen_random_bytes(greatest(1, least(p_len, 32))) b) x, generate_series(0, greatest(1, least(p_len, 32)) - 1) i;
$$;
revoke all on function public.random_code(int) from public, anon, authenticated;


-- ───────────────────────── 1. Reservation codes ─────────────────────────

create or replace function public.reserve_work(p_work uuid, p_method text, p_email text default null, p_name text default null, p_label text default null)
returns table(public_code text, vs text, reserved_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  a record; v_code text; v_vs text; v_until timestamptz := now() + interval '48 hours'; v_id uuid; v_email text := lower(nullif(trim(p_email), ''));
begin
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That email doesn''t look right.' using errcode = 'P0001';
  end if;
  select w.id, w.user_id, w.title, w.price, upper(coalesce(w.currency, 'CZK')) as currency, w.status into a
    from artworks w where w.id = p_work and w.visibility_online is distinct from 'private' for update;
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
  -- One work can't be reserved and let go over and over.
  if (select count(*) from sales s where s.artwork_id = a.id and s.public_code is not null and s.created_at > now() - interval '7 days') >= 3 then
    raise exception 'This work has been reserved a few times this week. Message the artist to buy it.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if (select count(*) from sales s where s.user_id = a.user_id and s.public_code is not null and s.created_at > now() - interval '1 day') >= 10 then
    raise exception 'This artist has had a lot of reservations today. Try again tomorrow or message them.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  if (select count(*) from sales s where s.public_code is not null and s.created_at > now() - interval '1 hour') >= 300 then
    raise exception 'Reservations are busy right now. Try again in a little while.' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  loop
    v_code := public.random_code(10);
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


-- ───────────────────────── 2. Certificates ─────────────────────────

create or replace function public.sale_completed()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_artist uuid; v_num text;
begin
  if new.artwork_id is null then return new; end if;
  select user_id into v_artist from artworks where id = new.artwork_id;
  if v_artist is null or new.user_id is distinct from v_artist then return new; end if;

  if lower(coalesce(new.status, '')) = 'completed' and lower(coalesce(old.status, '')) is distinct from 'completed' then
    update artworks set status = 'sold' where id = new.artwork_id;
    if new.confirmed_at is null then new.confirmed_at := now(); end if;
    if not exists (select 1 from certificates where sale_id = new.id) then
      v_num := 'ART-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('certificate_seq')::text, 4, '0') || '-' || public.random_code(4);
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

-- The public check page: the owner's short name ("Tereza K.") only for
-- numbers with the random ending, which can't be guessed one after another.
create or replace function public.verify_certificate(p_number text)
returns table (number text, issued_at timestamptz, revoked_at timestamptz, owner_display text,
               work_id uuid, title text, year int, medium text, width_cm numeric, height_cm numeric, image text,
               artist_name text, artist_username text)
language sql stable security definer set search_path = public as $$
  select c.number, c.issued_at, c.revoked_at,
         case when c.number ~ '^ART-[0-9]{4}-[0-9]+-[A-Z0-9]{4}$' then c.owner_display end,
         a.id, a.title, a.year, a.medium, a.width_cm, a.height_cm, a.images[1], p.full_name, p.username
  from certificates c
  join artworks a on a.id = c.artwork_id
  join profiles p on p.id = c.artist_id
  where c.number = upper(trim(p_number));
$$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;


-- ───────────────────────── 3. What visitors can read ─────────────────────────
-- Visitors (anon) read every column except the ones listed here.

do $$
declare
  t text;
  hidden text[];
  cols text;
begin
  foreach t in array array['artworks', 'pool_requests', 'artists', 'venues', 'profiles'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    hidden := case t
      when 'artworks' then array['location_lat', 'location_lng']
      when 'profiles' then array['email', 'lat', 'lng']
      else array['contact_email'] end;
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
      from information_schema.columns
     where table_schema = 'public' and table_name = t and column_name <> all (hidden);
    execute format('revoke select on public.%I from anon', t);
    execute format('grant select (%s) on public.%I to anon', cols, t);
  end loop;
end $$;


-- ───────────────────────── Checks ─────────────────────────
-- a) Columns visitors can't read (expect the 9 listed above, where the tables have them)
select table_name, column_name from information_schema.columns c
 where table_schema = 'public' and table_name in ('artworks', 'pool_requests', 'artists', 'venues', 'profiles')
   and not exists (select 1 from information_schema.column_privileges p
                    where p.grantee = 'anon' and p.privilege_type = 'SELECT'
                      and p.table_schema = 'public' and p.table_name = c.table_name and p.column_name = c.column_name)
 order by 1, 2;
