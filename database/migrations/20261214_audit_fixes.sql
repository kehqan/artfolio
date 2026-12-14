-- Audit fixes, part 1: database rules (Dec 2026).
-- Tightens who may write what. Run once in the Supabase SQL editor, after
-- the app change that ships with it is merged. Safe to run more than once.
--
-- Sections
--   1. Sales: only for your own works; sold + certificate only for the artist
--   2. Chats: a message's words and sender can't be changed afterwards
--   3. Agreements: only the right person can sign as the other side
--   4. "Only me" works stay private everywhere
--   5. Reservations: calm limits per work, per artist and overall
--   6. Delete my account works for people who have agreements
--   7. Deals: works must be the artist's own; frozen once signed
--   8. Guest messages: size limits and a daily cap
--   9. Old admin_settings table: not readable by everyone
--  10. Checks to run afterwards


-- ───────────────────────── 1. Sales ─────────────────────────

drop policy if exists "sales_all" on public.sales;
drop policy if exists "Sales are recorded by their owner" on public.sales;
drop policy if exists "sales_select_own" on public.sales;
drop policy if exists "sales_insert_own" on public.sales;
drop policy if exists "sales_update_own" on public.sales;
drop policy if exists "sales_delete_own" on public.sales;

create policy "sales_select_own" on public.sales for select to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = seller_id);

-- A sale is recorded by the artist, for one of their own works (or none).
create policy "sales_insert_own" on public.sales for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (seller_id is null or seller_id = (select auth.uid()))
    and (artwork_id is null or exists (
      select 1 from public.artworks a where a.id = artwork_id and a.user_id = (select auth.uid())))
  );

create policy "sales_update_own" on public.sales for update to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = seller_id)
  with check (
    user_id = (select auth.uid())
    and (seller_id is null or seller_id = (select auth.uid()))
    and (artwork_id is null or exists (
      select 1 from public.artworks a where a.id = artwork_id and a.user_id = (select auth.uid())))
  );

create policy "sales_delete_own" on public.sales for delete to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = seller_id);

-- Belt and braces: the "sold + certificate" step only runs for a sale the
-- work's own artist recorded.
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

drop trigger if exists rate_guard on public.sales;
create trigger rate_guard before insert on public.sales
  for each row execute function public.rate_guard('sale', '10', '100', '300');


-- ───────────────────────── 2. Chats ─────────────────────────
-- People in a chat may only mark messages read, and only change the chat's
-- preview and archive flags. Everything else goes through the app's
-- server routes or database functions.

revoke update on public.messages from anon, authenticated;
grant update (read_by_a, read_by_b) on public.messages to authenticated;

revoke update on public.conversations from anon, authenticated;
grant update (last_message_at, last_message_preview, archived_by_a, archived_by_b) on public.conversations to authenticated;


-- ───────────────────────── 3. Agreements ─────────────────────────

-- Who may sign as the other side:
--   * never the sender;
--   * when the other side has an Artomango account: that account, or the
--     signing link plus the emailed code;
--   * otherwise: the signing link, plus the emailed code when there is an email.
create or replace function public.sign_contract_as_counterparty(p_contract_id uuid, p_token text, p_signature text, p_code text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.contracts;
  s public.contract_sign_codes;
  sig text := nullif(trim(p_signature), '');
  v_by_code boolean := false;
  v_is_cp boolean;
  v_has_email boolean;
begin
  if sig is null or length(sig) > 200 then
    raise exception 'A signature name is required' using errcode = '22023';
  end if;

  select * into c from contracts where id = p_contract_id for update;
  if not found or c.status in ('draft', 'cancelled') then
    raise exception 'Contract not available for signing' using errcode = '42501';
  end if;
  if auth.uid() is not null and auth.uid() = c.initiator_id then
    raise exception 'You sent this agreement. The other side signs it.' using errcode = '42501', hint = 'own_contract';
  end if;
  v_is_cp := auth.uid() is not null and c.counterparty_id = auth.uid();
  if not (v_is_cp or (p_token is not null and c.counterparty_token is not null and c.counterparty_token = p_token)) then
    raise exception 'Contract not available for signing' using errcode = '42501';
  end if;
  if c.counterparty_signed_at is not null then
    raise exception 'Contract already signed by counterparty' using errcode = '23505';
  end if;

  v_has_email := nullif(trim(c.counterparty_email), '') is not null;
  if not v_is_cp and c.counterparty_id is not null and not v_has_email then
    raise exception 'Sign in to Artomango to sign this agreement.' using errcode = 'P0001', hint = 'sign_in';
  end if;

  -- Through a link: the email code must match.
  if not v_is_cp and v_has_email then
    if nullif(trim(p_code), '') is null then
      raise exception 'Enter the code we emailed you.' using errcode = 'P0001', hint = 'code_needed';
    end if;
    select * into s from contract_sign_codes where contract_id = c.id for update;
    if not found or s.expires_at < now() then
      return jsonb_build_object('error', 'That code has expired. Ask for a new one.');
    end if;
    if s.attempts >= 5 then
      return jsonb_build_object('error', 'Too many wrong tries. Ask for a new code.');
    end if;
    if s.code_hash <> sign_code_hash(c.id, p_code) then
      -- Returned, not raised, so the wrong try is counted.
      update contract_sign_codes set attempts = attempts + 1 where contract_id = c.id;
      return jsonb_build_object('error', 'That code isn''t right. Check the email and try again.');
    end if;
    delete from contract_sign_codes where contract_id = c.id;
    v_by_code := true;
  end if;

  perform set_config('artomango.signing_contract', c.id::text, true);
  update contracts set counterparty_signed_at = now(), counterparty_signature = sig where id = c.id;
  perform set_config('artomango.signing_contract', '', true);

  if v_by_code then
    update contract_signatures set signed_via = 'link, email confirmed with code'
     where contract_id = c.id and party = 'counterparty';
  end if;

  return get_contract_for_signing(c.id, p_token);
end $$;

create or replace function public.send_signing_code(p_contract_id uuid, p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  c public.contracts;
  s public.contract_sign_codes;
  v_code text;
begin
  select * into c from contracts where id = p_contract_id;
  if not found or c.status in ('draft', 'cancelled') or c.counterparty_signed_at is not null then
    raise exception 'Contract not available for signing' using errcode = '42501';
  end if;
  if auth.uid() is not null and auth.uid() = c.initiator_id then
    raise exception 'You sent this agreement. The other side signs it.' using errcode = '42501', hint = 'own_contract';
  end if;
  if auth.uid() is not null and c.counterparty_id = auth.uid() then
    return jsonb_build_object('needed', false);
  end if;
  if not (p_token is not null and c.counterparty_token is not null and c.counterparty_token = p_token) then
    raise exception 'Contract not available for signing' using errcode = '42501';
  end if;
  if nullif(trim(c.counterparty_email), '') is null then
    if c.counterparty_id is not null then
      raise exception 'Sign in to Artomango to sign this agreement.' using errcode = 'P0001', hint = 'sign_in';
    end if;
    return jsonb_build_object('needed', false);
  end if;

  select * into s from contract_sign_codes where contract_id = c.id for update;
  if found then
    if s.last_sent_at > now() - interval '45 seconds' then
      raise exception 'We just sent a code. Wait a minute before asking for a new one.' using errcode = 'P0001', hint = 'rate_limited';
    end if;
    if s.first_sent_at > now() - interval '1 day' and s.sent_today >= 6 then
      raise exception 'Too many codes today. Try again tomorrow or ask the sender for help.' using errcode = 'P0001', hint = 'rate_limited';
    end if;
  end if;

  v_code := lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into contract_sign_codes (contract_id, code_hash, email, expires_at)
  values (c.id, sign_code_hash(c.id, v_code), lower(trim(c.counterparty_email)), now() + interval '15 minutes')
  on conflict (contract_id) do update set
    code_hash = excluded.code_hash, email = excluded.email, expires_at = excluded.expires_at, attempts = 0,
    sent_today = case when contract_sign_codes.first_sent_at > now() - interval '1 day' then contract_sign_codes.sent_today + 1 else 1 end,
    first_sent_at = case when contract_sign_codes.first_sent_at > now() - interval '1 day' then contract_sign_codes.first_sent_at else now() end,
    last_sent_at = now();

  perform email_enqueue(null, c.counterparty_email, 'sign_code',
    jsonb_build_object('contract_id', c.id, 'code', v_code), interval '0 minutes', null);
  return jsonb_build_object('needed', true, 'email', lower(trim(c.counterparty_email)));
end $$;

-- Found while testing: signing through a link with the emailed code wrote a
-- signed_via value the table's check didn't allow, so that signature failed.
alter table public.contract_signatures drop constraint if exists contract_signatures_signed_via_check;
alter table public.contract_signatures add constraint contract_signatures_signed_via_check
  check (signed_via in ('account', 'link', 'link, email confirmed with code'));

-- Contract guard: the other side's email is fixed once the agreement is
-- sent (it decides where the signing code goes), and deleting an account
-- may clear that person's id on agreements they were part of.
create or replace function public.guard_contract_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  is_app      boolean := coalesce(auth.role(), '') in ('anon', 'authenticated');
  is_init     boolean := auth.uid() is not null and auth.uid() = old.initiator_id;
  is_cp       boolean := auth.uid() is not null and auth.uid() = old.counterparty_id;
  via_link    boolean := current_setting('artomango.signing_contract', true) = old.id::text;
  deleting    text    := nullif(current_setting('artomango.deleting_user', true), '');
  any_signed  boolean := old.initiator_signed_at is not null or old.counterparty_signed_at is not null;
begin
  -- An account being deleted: only its own id may be cleared, nothing else.
  if deleting is not null and deleting in (old.initiator_id::text, old.counterparty_id::text)
     and (to_jsonb(new) - 'initiator_id' - 'counterparty_id' - 'updated_at')
         = (to_jsonb(old) - 'initiator_id' - 'counterparty_id' - 'updated_at')
     and (new.initiator_id is not distinct from old.initiator_id or (new.initiator_id is null and old.initiator_id::text = deleting))
     and (new.counterparty_id is not distinct from old.counterparty_id or (new.counterparty_id is null and old.counterparty_id::text = deleting)) then
    return new;
  end if;

  if is_app then
    -- Terms
    if public.contract_terms_json(new) is distinct from public.contract_terms_json(old)
       and (not is_init or any_signed) then
      raise exception 'Contract terms are locked once signed, and only the sender can edit them'
        using errcode = '42501';
    end if;
    -- The other side's email is where the signing code goes: fixed once sent.
    if new.counterparty_email is distinct from old.counterparty_email and old.status is distinct from 'draft' then
      raise exception 'The other side''s email can''t change after the agreement is sent. Cancel it and send a new one.'
        using errcode = '42501';
    end if;
    -- Who the contract is with
    if new.counterparty_id is distinct from old.counterparty_id
       or new.counterparty_token is distinct from old.counterparty_token then
      if not is_init or any_signed then
        raise exception 'Only the sender can change who the contract is with, before signing'
          using errcode = '42501';
      end if;
    end if;
    -- Signatures: each side signs only for itself, and never un-signs.
    if (new.initiator_signed_at, new.initiator_signature)
       is distinct from (old.initiator_signed_at, old.initiator_signature) then
      if not is_init or old.initiator_signed_at is not null or new.initiator_signed_at is null
         or nullif(trim(new.initiator_signature), '') is null then
        raise exception 'Not allowed to change the sender''s signature' using errcode = '42501';
      end if;
      new.initiator_signed_at := now();
    end if;
    if (new.counterparty_signed_at, new.counterparty_signature)
       is distinct from (old.counterparty_signed_at, old.counterparty_signature) then
      if not (is_cp or via_link) or is_init or old.counterparty_signed_at is not null
         or new.counterparty_signed_at is null or nullif(trim(new.counterparty_signature), '') is null then
        raise exception 'Not allowed to change the other party''s signature' using errcode = '42501';
      end if;
      new.counterparty_signed_at := now();
    end if;
    if (new.initiator_signed_at is not null or new.counterparty_signed_at is not null)
       and old.status = 'draft' then
      raise exception 'Send the contract before signing it' using errcode = '42501';
    end if;
    if old.status = 'signed' and new.status is distinct from old.status then
      raise exception 'A fully signed contract can''t change status' using errcode = '42501';
    end if;
    if old.status = 'cancelled' and new.status is distinct from old.status then
      raise exception 'A cancelled contract can''t be reopened' using errcode = '42501';
    end if;
  end if;

  -- Status follows the signatures (unless the contract is being cancelled).
  if new.status is distinct from 'cancelled' then
    if new.initiator_signed_at is not null and new.counterparty_signed_at is not null then
      new.status := 'signed';
      new.executed_at := coalesce(new.executed_at, now());
    elsif new.initiator_signed_at is not null or new.counterparty_signed_at is not null then
      new.status := 'partially_signed';
      new.executed_at := null;
    elsif new.status = 'signed' or new.status = 'partially_signed' then
      raise exception 'Status can''t be set to signed without signatures' using errcode = '42501';
    end if;
  end if;

  return new;
end $$;


-- ───────────────────────── 4. "Only me" works ─────────────────────────
-- Seen by the artist, admins, and the people in a deal or agreement that
-- includes the work. Nobody else.

drop policy if exists "artworks_select" on public.artworks;
create policy "artworks_select" on public.artworks for select
  using (
    visibility_online is distinct from 'private'
    or user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.deals d
                where artworks.id = any (d.artwork_ids)
                  and (select auth.uid()) in (d.artist_id, d.venue_id))
    or exists (select 1 from public.contract_artworks ca join public.contracts c on c.id = ca.contract_id
                where ca.artwork_id = artworks.id
                  and (select auth.uid()) in (c.initiator_id, c.counterparty_id))
  );

-- The label page's "more by this artist" list skips Only me works.
-- (The labelled work itself still shows: it is on a real wall.)
create or replace function public.label_page(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l public.wall_labels;
  a public.artworks;
  sold boolean;
begin
  select * into l from public.wall_labels where code = upper(left(p_code, 12));
  if l.id is null then return null; end if;
  select * into a from public.artworks where id = l.artwork_id;
  if a.id is null then return null; end if;
  sold := lower(coalesce(a.status, '')) = 'sold';

  return jsonb_build_object(
    'label', jsonb_build_object(
      'code', l.code, 'sales', case when sold then 'off' else l.sales end, 'sold', sold,
      'place_name', l.place_name, 'place_city', l.place_city,
      'starts_on', l.starts_on, 'ends_on', l.ends_on, 'note', l.note,
      'place', (select jsonb_build_object('username', p.username, 'avatar_url', p.avatar_url, 'name', coalesce(nullif(p.venue_name, ''), p.full_name))
                from public.profiles p where p.id = l.place_profile)
    ),
    'work', jsonb_build_object(
      'id', a.id, 'title', a.title, 'year', a.year, 'medium', a.medium,
      'width_cm', a.width_cm, 'height_cm', a.height_cm, 'depth_cm', a.depth_cm,
      'images', coalesce(to_jsonb(a.images), '[]'::jsonb), 'description', a.description,
      'editions', a.editions, 'framed', a.framed, 'certificate_id', a.certificate_id,
      'authentication_status', a.authentication_status,
      'price', case when l.sales = 'price' and not sold then a.price end,
      'currency', case when l.sales = 'price' and not sold then a.currency end
    ),
    'artist', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'username', p.username,
                                         'avatar_url', p.avatar_url, 'location', p.location, 'bio', left(p.bio, 400))
               from public.profiles p where p.id = a.user_id),
    'followers', (select count(*) from public.followers f where f.following_id = a.user_id),
    'passport', coalesce((
      select jsonb_agg(e order by e->>'date' desc nulls last) from (
        select jsonb_build_object('event_type', pe.event_type, 'date', pe.date, 'location', pe.location,
                                  'owner_name', case when pe.is_anonymous then null else pe.owner_name end) as e
        from public.provenance_entries pe where pe.artwork_id = a.id
        order by pe.date desc nulls last limit 3
      ) x), '[]'::jsonb),
    'passport_count', (select count(*) from public.provenance_entries pe where pe.artwork_id = a.id),
    'more', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'image', o.images[1]))
      from (select id, title, images from public.artworks
            where user_id = a.user_id and id <> a.id and coalesce(array_length(images, 1), 0) > 0
              and lower(coalesce(status, '')) not in ('concept', 'in_progress')
              and visibility_online is distinct from 'private'
            order by created_at desc limit 6) o), '[]'::jsonb),
    -- Other works with a label in the same place right now.
    'neighbours', coalesce((
      select jsonb_agg(jsonb_build_object('code', n.code, 'title', w.title, 'image', w.images[1], 'artist', ap.full_name))
      from (select distinct on (x.artwork_id) x.code, x.artwork_id from public.wall_labels x
            where x.id <> l.id and x.artwork_id <> l.artwork_id
              and ((l.place_profile is not null and x.place_profile = l.place_profile)
                   or (l.project_id is not null and x.project_id = l.project_id))
              and (x.ends_on is null or x.ends_on >= current_date)
            order by x.artwork_id, x.created_at desc limit 8) n
      join public.artworks w on w.id = n.artwork_id
      left join public.profiles ap on ap.id = w.user_id), '[]'::jsonb)
  );
end;
$$;

-- The public pitch for a wished-for place shows no Only me works.
create or replace function public.wish_pitch(p_place uuid)
returns table(name text, district text, photo text, status text, asks integer, works integer, images text[], districts jsonb)
language sql stable security definer set search_path = public as $$
  select p.name, p.district, p.photos[1], p.status,
         (select count(*)::int from wish_asks a where a.place_id = p.id),
         (select coalesce(sum(cardinality(a.artwork_ids)), 0)::int from wish_asks a where a.place_id = p.id),
         array(select w.images[1] from wish_asks a cross join lateral unnest(a.artwork_ids) x(wid)
                join artworks w on w.id = x.wid and cardinality(w.images) > 0
                                and w.visibility_online is distinct from 'private'
               where a.place_id = p.id order by a.updated_at desc limit 12),
         coalesce((select jsonb_agg(jsonb_build_object('name', d, 'n', n) order by n desc)
                     from (select coalesce(nullif(btrim(pr.location), ''), 'Prague') d, count(*)::int n
                             from wish_asks a join profiles pr on pr.id = a.artist_id
                            where a.place_id = p.id group by 1 order by 2 desc limit 4) t), '[]'::jsonb)
    from wish_places p
   where p.id = p_place and p.published;
$$;


-- ───────────────────────── 5. Reservations ─────────────────────────
-- Email stays optional for buyers. New limits: 3 reservations of one work
-- per week, 10 per artist per day, 300 across Artomango per hour.

create index if not exists sales_reservations_idx on public.sales (created_at) where public_code is not null;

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


-- ───────────────────────── 6. Delete my account ─────────────────────────
-- Agreements keep their text and signatures; the deleted person's id on
-- them becomes empty. The contract guard allows exactly that change.

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = me and role = 'admin') then
    raise exception 'An admin account can''t delete itself here. Remove the admin role first.' using errcode = '42501';
  end if;
  -- Agreements this person sent that aren't signed by both sides go with them.
  delete from contracts where initiator_id = me and executed_at is null;
  perform set_config('artomango.deleting_user', me::text, true);
  -- Everything else follows from the account (works, posts, chats, deals...).
  delete from auth.users where id = me;
  perform set_config('artomango.deleting_user', '', true);
end $$;

create or replace function public.admin_delete_user(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if p_id = auth.uid() then raise exception 'You can''t delete your own admin account here' using errcode = '42501'; end if;
  delete from contracts where initiator_id = p_id and executed_at is null;
  perform set_config('artomango.deleting_user', p_id::text, true);
  delete from auth.users where id = p_id;
  perform set_config('artomango.deleting_user', '', true);
end $$;


-- ───────────────────────── 7. Deals ─────────────────────────

create or replace function public.deals_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.artist_id <> old.artist_id or new.venue_id <> old.venue_id
     or new.started_by <> old.started_by or new.created_at <> old.created_at then
    raise exception 'These details of a deal cannot change';
  end if;
  -- A signed deal is a record: only its chat link may still be filled in.
  if old.status = 'signed'
     and (to_jsonb(new) - 'conversation_id' - 'updated_at') is distinct from (to_jsonb(old) - 'conversation_id' - 'updated_at') then
    raise exception 'A signed deal can''t change';
  end if;
  if new.status <> old.status then
    if new.status in ('interested', 'declined') and (old.status <> 'sent' or auth.uid() = old.started_by) then
      raise exception 'Only the person who received it can answer';
    elsif new.status = 'withdrawn' and (old.status not in ('sent', 'interested') or auth.uid() <> old.started_by) then
      raise exception 'Only the person who started it can withdraw';
    elsif new.status = 'agreement_sent' and old.status not in ('interested', 'agreement_sent') then
      raise exception 'Send an agreement after someone is interested';
    elsif new.status = 'signed' and (old.status <> 'agreement_sent' or new.contract_id is null
      or not exists (select 1 from contracts c where c.id = new.contract_id and c.executed_at is not null
                       and ((c.initiator_id = new.artist_id and c.counterparty_id = new.venue_id)
                         or (c.initiator_id = new.venue_id and c.counterparty_id = new.artist_id)))) then
      raise exception 'A deal is done when its agreement is signed by both';
    elsif new.status = 'sent' then
      raise exception 'A deal cannot go back to sent';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- The works in a deal must be the deal artist's own.
create or replace function public.deals_works_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.artwork_ids is distinct from old.artwork_ids then
    if exists (select 1 from unnest(new.artwork_ids) x(id)
                where not exists (select 1 from artworks a where a.id = x.id and a.user_id = new.artist_id)) then
      raise exception 'A deal can only include the artist''s own works' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists deals_works_guard on public.deals;
create trigger deals_works_guard before insert or update of artwork_ids on public.deals
  for each row execute function public.deals_works_guard();


-- ───────────────────────── 8. Guest messages ─────────────────────────

create or replace function public.start_guest_conversation(p_recipient_id uuid, p_guest_name text, p_guest_email text, p_body text, p_context_type text default 'direct', p_context_id text default null, p_context_title text default null, p_context_meta jsonb default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_name  text := left(trim(coalesce(p_guest_name, '')), 100);
  v_email text := lower(left(trim(coalesce(p_guest_email, '')), 200));
  v_body  text := left(trim(coalesce(p_body, '')), 4000);
  v_meta  jsonb := case when p_context_meta is null or length(p_context_meta::text) > 4000 then null else p_context_meta end;
  v_convo uuid;
begin
  if v_name = '' or v_body = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Name, valid email and message are required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_recipient_id) then
    raise exception 'Recipient not found' using errcode = '22023';
  end if;
  -- Spam brake: 5 per email per hour; per recipient 20 an hour and 60 a day.
  if (select count(*) from public.conversations
      where guest_email = v_email and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.conversations
      where participant_b = p_recipient_id and participant_a is null
        and created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.conversations
      where participant_b = p_recipient_id and participant_a is null
        and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Too many messages, try again later' using errcode = '53400';
  end if;

  insert into public.conversations (
    participant_a, participant_b, context_type, context_id, context_title, context_meta,
    guest_name, guest_email, last_message_at, last_message_preview
  ) values (
    null, p_recipient_id, left(coalesce(nullif(p_context_type, ''), 'direct'), 40), left(p_context_id, 100),
    left(p_context_title, 200), v_meta, v_name, v_email, now(), left(v_body, 120)
  ) returning id into v_convo;

  insert into public.messages (conversation_id, sender_id, guest_name, guest_email, body, read_by_a, read_by_b)
  values (v_convo, null, v_name, v_email, v_body, true, false);

  insert into public.notifications (user_id, type, title, body, data)
  values (p_recipient_id, 'message', 'Message from ' || v_name, left(v_body, 80),
          jsonb_build_object('conversation_id', v_convo));

  return v_convo;
end;
$$;


-- ───────────────────────── 9. admin_settings ─────────────────────────
-- Old key/value table no screen uses. Admins keep access.

drop policy if exists "Admin settings readable by authenticated" on public.admin_settings;


-- ───────────────────────── 10. Checks ─────────────────────────
-- Run these after the script. Each should return what the comment says.

-- a) Policies on sales (expect 4 rows: sales_select_own, sales_insert_own, sales_update_own, sales_delete_own)
select policyname, cmd from pg_policies where tablename = 'sales' order by policyname;

-- b) Chat columns people may update (expect read_by_a, read_by_b, and the 4 conversation columns)
select table_name, column_name from information_schema.column_privileges
 where grantee = 'authenticated' and privilege_type = 'UPDATE' and table_name in ('messages', 'conversations')
 order by 1, 2;

-- c) Sales recorded against someone else's work before this fix (expect 0 rows).
--    If any show up, send them to Claude before doing anything with them.
select s.id, s.created_at, s.status, s.artwork_id
  from public.sales s join public.artworks a on a.id = s.artwork_id
 where s.user_id is distinct from a.user_id;

-- d) Certificates whose sale wasn't recorded by the artist (expect 0 rows).
select c.number, c.issued_at, c.revoked_at
  from public.certificates c join public.sales s on s.id = c.sale_id
 where s.user_id is distinct from c.artist_id;

-- e) Deals with works that aren't the artist's own (expect 0 rows).
select d.id, d.status from public.deals d
 where exists (select 1 from unnest(d.artwork_ids) x(id)
                where not exists (select 1 from public.artworks a where a.id = x.id and a.user_id = d.artist_id));
