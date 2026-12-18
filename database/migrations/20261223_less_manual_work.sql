-- Less manual work, part 1 (December 2026): one tap Sold, scan your own
-- label, "Did it sell?" and the weekly one minute check.
-- Run once in the Supabase SQL editor, after 20261222_admin_activity.sql.
-- Safe to run again.
--
-- An artist taps "It sold" on a work (or on several in Works). One call
-- does everything that used to be separate chores:
--   * records the sale (paid -> Sold + certificate, through the existing
--     sales triggers; not paid yet -> the work waits as Reserved);
--   * a work someone reserved through its Buy button or label is taken to
--     be sold to that person: the reservation is completed instead;
--   * open offers and requests with the work drop it (the deal is withdrawn
--     or declined when it was the only work in it), and the place is told;
--   * a place showing the work on a signed deal is told it sold;
--   * "Places to ask" asks drop the work.
-- The public site, work page and wall label read the work's status, so they
-- say Sold by themselves. Undo in the app happens before this runs; after
-- that, a sale can still be changed in Sales.

create or replace function public.mark_sold(
  p_work_ids uuid[],
  p_paid boolean default true,
  p_price numeric default null,
  p_buyer_name text default null,
  p_buyer_email text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  a record;
  d record;
  v_hold uuid;
  v_sale uuid;
  v_sales uuid[] := '{}';
  v_holds int := 0;
  v_offers int := 0;
  v_asks int := 0;
  v_told uuid[] := '{}';
  v_done int := 0;
  v_me text;
  v_out boolean;
  v_n int;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_work_ids is null or cardinality(p_work_ids) = 0 then return jsonb_build_object('works', 0); end if;
  if cardinality(p_work_ids) > 10 then
    raise exception 'Up to 10 works at a time' using errcode = 'P0001', hint = 'too_many';
  end if;
  if p_price is not null and (p_price < 0 or p_price > 100000000) then
    raise exception 'That price looks wrong' using errcode = 'P0001';
  end if;

  select coalesce(nullif(trim(full_name), ''), 'The artist') into v_me from profiles where id = me;

  for a in
    select w.id, w.title, w.price, w.currency, w.status, coalesce(w.edition_total, 0) as ed_total, coalesce(w.edition_open, false) as ed_open
      from artworks w
     where w.id = any(p_work_ids) and w.user_id = me
  loop
    -- A one-off work that already sold stays as it is.
    if lower(coalesce(a.status, '')) = 'sold' and a.ed_total <= 1 and not a.ed_open then continue; end if;

    -- Someone reserved it: that person is the buyer.
    select s.id into v_hold from sales s
     where s.artwork_id = a.id and s.public_code is not null and lower(s.status) = 'pending'
     order by s.created_at desc limit 1;

    if v_hold is not null then
      if p_paid then
        update sales set status = 'Completed', confirmed_at = now(),
               sale_price = coalesce(p_price, sale_price)
         where id = v_hold;
      end if;
      v_holds := v_holds + 1;
      v_sales := v_sales || v_hold;
    else
      insert into sales (user_id, seller_id, artwork_id, sale_price, currency, status, buyer_name, buyer_email, sale_date, notes)
      values (me, me, a.id, coalesce(p_price, a.price, 0), coalesce(a.currency, 'CZK'),
              case when p_paid then 'Completed' else 'Pending' end,
              nullif(trim(p_buyer_name), ''), lower(nullif(trim(p_buyer_email), '')),
              current_date, 'Marked sold on Artomango')
      returning id into v_sale;
      v_sales := v_sales || v_sale;
      if not p_paid then
        update artworks set status = 'reserved' where id = a.id and lower(coalesce(status, '')) not in ('sold', 'reserved');
      end if;
    end if;
    v_done := v_done + 1;

    -- Only a work that is now gone leaves offers and asks (a print of 20
    -- with copies left stays in them).
    select lower(coalesce(status, '')) in ('sold', 'reserved') and not coalesce(edition_open, false)
           and not (coalesce(edition_total, 0) > 1 and coalesce(editions_sold, 0) < coalesce(edition_total, 0))
      into v_out from artworks where id = a.id;
    if not v_out then continue; end if;

    for d in
      select id, venue_id, started_by, status, artwork_ids from deals
       where artist_id = me and a.id = any(artwork_ids)
         and status in ('sent', 'interested', 'agreement_sent', 'signed')
    loop
      if d.status = 'signed' then
        insert into notifications (user_id, type, title, body, data)
        values (d.venue_id, 'work_sold', coalesce(a.title, 'A work') || ' has sold',
                v_me || ' sold it. They will be in touch about taking it off the wall.',
                jsonb_build_object('artwork_id', a.id, 'deal_id', d.id, 'href', '/dashboard/inbox'));
        v_told := array_append(v_told, d.venue_id);
        continue;
      end if;

      if cardinality(d.artwork_ids) > 1 then
        update deals set artwork_ids = array_remove(artwork_ids, a.id) where id = d.id;
      elsif d.started_by = me and d.status in ('sent', 'interested') then
        update deals set status = 'withdrawn' where id = d.id;
      elsif d.started_by <> me and d.status = 'sent' then
        update deals set status = 'declined' where id = d.id;
      end if;
      -- An agreement already on its way stays; the place is told either way.
      insert into notifications (user_id, type, title, body, data)
      values (d.venue_id, 'work_sold', coalesce(a.title, 'A work') || ' has sold',
              v_me || ' sold it, so it is no longer part of your conversation about a wall.',
              jsonb_build_object('artwork_id', a.id, 'deal_id', d.id, 'href', '/dashboard/inbox'));
      v_offers := v_offers + 1;
      v_told := array_append(v_told, d.venue_id);
    end loop;

    update wish_asks set artwork_ids = array_remove(artwork_ids, a.id)
     where artist_id = me and a.id = any(artwork_ids);
    get diagnostics v_n = row_count;
    v_asks := v_asks + v_n;
  end loop;

  -- Asks left with no works are taken back.
  delete from wish_asks where artist_id = me and cardinality(artwork_ids) = 0;

  return jsonb_build_object(
    'works', v_done,
    'sales', to_jsonb(v_sales),
    'paid', p_paid,
    'holds', v_holds,
    'offers', v_offers,
    'asks', v_asks,
    'told', (select coalesce(jsonb_agg(distinct coalesce(nullif(trim(p.venue_name), ''), p.full_name)), '[]'::jsonb)
               from profiles p where p.id = any(v_told)),
    'certs', (select coalesce(jsonb_agg(c.number order by c.issued_at), '[]'::jsonb)
                from certificates c where c.sale_id = any(v_sales) and c.revoked_at is null)
  );
end $$;

revoke all on function public.mark_sold(uuid[], boolean, numeric, text, text) from public, anon;
grant execute on function public.mark_sold(uuid[], boolean, numeric, text, text) to authenticated;


-- ─────────────── 2. "Did it sell?" and the weekly one minute check ───────────────
-- Artomango asks only about what it could not work out by itself, at most 5
-- cards, and never the same thing again too soon:
--   hold_ended  a reservation ran out without payment: did they buy it?
--   buy_tap     someone tapped Buy in the last 2 weeks: did it sell?
--   details     works still missing a photo or a size (one card for all)
--   stale       for sale more than 4 months: still yours?
-- An answer is kept in tidy_answers with a quiet time, so the card stays away.

create table if not exists public.tidy_answers (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('hold_ended', 'buy_tap', 'details', 'stale')),
  ref_id uuid not null,
  answer text not null check (answer in ('yes', 'not_yet', 'keep', 'not_for_sale', 'later')),
  snooze_until timestamptz not null,
  answered_at timestamptz not null default now(),
  primary key (user_id, kind, ref_id)
);
alter table public.tidy_answers enable row level security;
revoke all on public.tidy_answers from anon, authenticated;
grant select on public.tidy_answers to authenticated;
drop policy if exists "Artists see their answers" on public.tidy_answers;
create policy "Artists see their answers" on public.tidy_answers
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.tidy_cards_for(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with mine as (
    select a.id, a.title, a.images[1] as image, a.created_at, a.width_cm, a.height_cm,
           coalesce(array_length(a.images, 1), 0) as pics,
           lower(coalesce(nullif(a.status, ''), 'available')) as st, coalesce(a.sale_method, '') as how
      from artworks a where a.user_id = p_user
  ),
  quiet as (
    select kind, ref_id from tidy_answers where user_id = p_user and snooze_until > now()
  ),
  held as (
    select distinct on (s.artwork_id) 'hold_ended'::text as kind, m.id as ref, m.id, m.title, m.image,
           s.reserved_until as at, null::int as n, 1 as rank
      from sales s join mine m on m.id = s.artwork_id
     where s.user_id = p_user and s.public_code is not null and lower(s.status) = 'cancelled'
       and s.reserved_until between now() - interval '14 days' and now()
       and m.st in ('available', 'complete')
       and not exists (select 1 from quiet q where q.kind = 'hold_ended' and q.ref_id = m.id)
     order by s.artwork_id, s.reserved_until desc
  ),
  tapped as (
    select 'buy_tap'::text as kind, m.id as ref, m.id, m.title, m.image, max(b.hour) as at, count(*)::int as n, 2 as rank
      from buy_clicks b join mine m on m.id = b.artwork_id
     where b.hour > now() - interval '14 days' and m.st in ('available', 'complete')
       and not exists (select 1 from held h where h.id = m.id)
       and not exists (select 1 from quiet q where q.kind = 'buy_tap' and q.ref_id = m.id)
     group by m.id, m.title, m.image
  ),
  details as (
    select 'details'::text as kind, p_user as ref, null::uuid as id, null::text as title,
           (array_agg(m.image order by m.created_at desc) filter (where m.image is not null))[1] as image,
           null::timestamptz as at, count(*)::int as n, 3 as rank
      from mine m
     where m.st in ('available', 'complete', 'reserved') and (m.pics = 0 or m.width_cm is null or m.height_cm is null)
       and not exists (select 1 from quiet q where q.kind = 'details' and q.ref_id = p_user)
    having count(*) > 0
  ),
  stale as (
    select 'stale'::text as kind, m.id as ref, m.id, m.title, m.image, m.created_at as at, null::int as n, 4 as rank
      from mine m
     where m.st in ('available', 'complete') and m.how <> 'not_for_sale' and m.created_at < now() - interval '120 days'
       and not exists (select 1 from tapped t where t.id = m.id)
       and not exists (select 1 from deals d where d.artist_id = p_user and d.status = 'signed' and m.id = any(d.artwork_ids))
       and not exists (select 1 from quiet q where q.kind = 'stale' and q.ref_id = m.id)
     order by m.created_at limit 2
  ),
  everything as (
    select * from held union all select * from tapped union all select * from details union all select * from stale
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'ref', ref, 'id', id, 'title', title, 'image', image, 'at', at, 'n', n)
                            order by rank, at desc nulls last), '[]'::jsonb)
    from (select * from everything order by rank, at desc nulls last limit 5) x;
$$;
revoke all on function public.tidy_cards_for(uuid) from public, anon, authenticated;

create or replace function public.tidy_cards() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then '[]'::jsonb else public.tidy_cards_for(auth.uid()) end;
$$;
revoke all on function public.tidy_cards() from public, anon;
grant execute on function public.tidy_cards() to authenticated;

-- An answer. Sold is done with mark_sold first; this only keeps the card away.
create or replace function public.tidy_answer(p_kind text, p_ref uuid, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind = 'details' then p_ref := me;
  elsif not exists (select 1 from artworks where id = p_ref and user_id = me) then
    raise exception 'Not your work' using errcode = '42501';
  end if;
  insert into tidy_answers (user_id, kind, ref_id, answer, snooze_until)
  values (me, p_kind, p_ref, p_answer, now() + case p_answer
            when 'yes' then interval '365 days' when 'not_for_sale' then interval '365 days'
            when 'keep' then interval '90 days' when 'not_yet' then interval '14 days' else interval '7 days' end)
  on conflict (user_id, kind, ref_id) do update
    set answer = excluded.answer, snooze_until = excluded.snooze_until, answered_at = now();
  if p_answer = 'not_for_sale' then
    update artworks set sale_method = 'not_for_sale' where id = p_ref and user_id = me;
  end if;
end $$;
revoke all on function public.tidy_answer(text, uuid, text) from public, anon;
grant execute on function public.tidy_answer(text, uuid, text) to authenticated;

-- Monday morning: one email to each artist with something to check.
-- Nothing to check means no email.
create or replace function public.email_weekly_minute() returns int
language plpgsql security definer set search_path = public as $$
declare x record; v_cards jsonb; n int := 0;
begin
  for x in select distinct a.user_id from artworks a join profiles p on p.id = a.user_id
            where coalesce(p.role, 'artist') = 'artist' loop
    v_cards := tidy_cards_for(x.user_id);
    if jsonb_array_length(v_cards) > 0 then
      perform email_once(x.user_id, null, 'weekly_minute', jsonb_build_object('n', jsonb_array_length(v_cards)),
                         'weekly_minute:' || x.user_id || ':' || to_char(now(), 'IYYY-IW'));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.email_weekly_minute() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('artomango-weekly-minute');
exception when others then null; end $$;
-- Mondays 7:00 UTC = 8:00 in Prague (9:00 in summer).
do $$ begin
  perform cron.schedule('artomango-weekly-minute', '0 7 * * 1', 'select public.email_weekly_minute()');
exception when others then raise notice 'pg_cron not available: %', sqlerrm; end $$;

-- The email itself. Same as 20261126_security_hardening.sql, plus weekly_minute.
create or replace function public.email_compose(r public.email_outbox, p_site text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cr public.content_reports; v_why text; c public.contracts;
begin
  if r.kind = 'weekly_minute' then
    return (
      with cards as (select value as card from jsonb_array_elements(tidy_cards_for(r.user_id)))
      select case when count(*) = 0 then null else jsonb_build_object(
        'label', 'Your week in one minute',
        'subject', case when count(*) = 1 then 'One thing to check this week' else count(*) || ' things to check this week' end,
        'heading', 'Your week in one minute',
        'greeting', 'Hi ' || coalesce(split_part(nullif(trim((select full_name from profiles where id = r.user_id)), ''), ' ', 1), 'there') || ',',
        'paras', jsonb_build_array('Artomango kept your page, labels and offers up to date. These are the only things it couldn''t work out by itself:')
          || coalesce(jsonb_agg(case card->>'kind'
               when 'hold_ended' then 'The hold on ' || (card->>'title') || ' ran out. Did they buy it?'
               when 'buy_tap' then 'Someone tapped Buy on ' || (card->>'title') || '. Did it sell?'
               when 'details' then (card->>'n') || case when (card->>'n') = '1' then ' work needs' else ' works need' end || ' a photo or a size.'
               else (card->>'title') || ' has been for sale a while. Still yours?' end), '[]'::jsonb),
        'button', 'Check in one minute',
        'url', p_site || '/dashboard?sheet=tidy',
        'line', 'One tap each. Nothing else to update.') end
        from cards);
  end if;
  if r.kind = 'sign_code' then
    select * into c from contracts where id = (r.data->>'contract_id')::uuid;
    if not found or c.counterparty_signed_at is not null then return null; end if;
    return jsonb_build_object(
      'label', 'Signing code',
      'subject', 'Your signing code: ' || (r.data->>'code'),
      'heading', 'Your code is ' || (r.data->>'code'),
      'greeting', 'Hi ' || coalesce(nullif(trim(c.counterparty_name), ''), 'there') || ',',
      'paras', jsonb_build_array(
        'Type this code on the agreement page to sign "' || c.title || '". It works for 15 minutes.',
        'It shows us the person signing is the one this agreement was sent to. If you didn''t ask for it, ignore this email. Nobody can sign without the code.'),
      'button', 'Back to the agreement',
      'url', p_site || '/contracts/sign/' || c.id || '?t=' || c.counterparty_token,
      'line', 'Your code: ' || (r.data->>'code'));
  end if;
  if r.kind in ('report_received', 'report_new') then
    select * into cr from content_reports where id = (r.data->>'report_id')::bigint;
    if not found then return null; end if;
    v_why := case cr.reason when 'copyright' then 'It copies someone''s work'
                            when 'illegal' then 'It breaks the law'
                            when 'personal' then 'It shares someone''s private details'
                            when 'abuse' then 'Spam, a scam or harassment'
                            else 'Something else' end;
    if r.kind = 'report_received' then
      return jsonb_build_object(
        'label', 'Report received',
        'subject', 'We got your report',
        'heading', 'We got your report',
        'greeting', 'Hi ' || cr.reporter_name || ',',
        'paras', jsonb_build_array(
          'Thanks for telling us. A person, not a machine, will look at it and write back to you at this address, usually within 3 working days.',
          'If it''s urgent, reply to this email.'),
        'facts', jsonb_build_array(jsonb_build_array('Page', cr.url), jsonb_build_array('Why', v_why), jsonb_build_array('Report number', '#' || cr.id)),
        'button', 'See what happens next', 'url', p_site || '/report#next',
        'line', 'A person will look at it and write back.');
    end if;
    return jsonb_build_object(
      'label', 'New report',
      'subject', 'New report #' || cr.id || ': ' || v_why,
      'heading', 'Someone reported a page',
      'paras', jsonb_build_array(
        cr.reporter_name || ' (' || cr.reporter_email || ') reported ' || cr.url || '.',
        case when cr.rights_holder then 'They say it''s their work, or they act for the artist.' else 'They don''t say it''s their work.' end),
      'quote', left(cr.details, 600),
      'facts', jsonb_build_array(jsonb_build_array('Why', v_why), jsonb_build_array('Report number', '#' || cr.id)),
      'button', 'Open the page', 'url', cr.url,
      'line', v_why);
  end if;
  return email_compose_base(r, p_site);
end $$;

revoke all on function public.email_compose(public.email_outbox, text) from public, anon, authenticated;
