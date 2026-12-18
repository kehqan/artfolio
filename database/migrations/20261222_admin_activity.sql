-- Admin: an artist's or venue's deals and sales on their People page (round 2
-- testers, Dec 2026: "Deals 3 · Sales 3, but I can't see them anywhere"),
-- and the numbers the delete dialog needs. Admins only (a fresh
-- authenticator code, is_admin() from 20261219_admin_2fa.sql). Read only.
-- Safe to run more than once.

create or replace function public.admin_person_activity(p_id uuid)
returns table (
  kind text, id uuid, at timestamptz, other text, what text, n_works integer,
  status text, amount numeric, currency text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
    select 'deal'::text, d.id, d.updated_at,
           coalesce(nullif(o.full_name, ''), o.username, '?')::text,
           (select a.title from artworks a where a.id = d.artwork_ids[1])::text,
           cardinality(d.artwork_ids)::int, d.status::text, null::numeric, null::text
      from deals d
      left join profiles o on o.id = case when d.artist_id = p_id then d.venue_id else d.artist_id end
     where p_id in (d.artist_id, d.venue_id)
    union all
    select 'sale'::text, s.id, coalesce(s.sale_date::timestamptz, s.created_at),
           nullif(btrim(coalesce(s.buyer_name, '')), '')::text,
           (select a.title from artworks a where a.id = s.artwork_id)::text,
           1, lower(coalesce(s.status, ''))::text, s.sale_price, s.currency::text
      from sales s
     where s.user_id = p_id
    order by 3 desc
    limit 200;
end $$;
revoke all on function public.admin_person_activity(uuid) from public, anon;
grant execute on function public.admin_person_activity(uuid) to authenticated;
