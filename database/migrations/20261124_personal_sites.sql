-- Already run on the live database in November 2026. Added to the repository
-- in December 2026 so the database can be rebuilt and reviewed from here.

-- Personal sites: theme and extra content for public pages, plus a
-- public read of signed shows ("On show now" and "Wall history").
-- Safe to run more than once.

-- 1. One settings field for the site look and its extra sections.
alter table public.store_settings
  add column if not exists site jsonb not null default '{}'::jsonb;

-- 2. Signed shows for a person's public page. Only shows that both sides
--    signed through Artomango, and only public facts: who, which works, where
--    and when. No terms, prices or notes.
create or replace function public.public_wall_history(p_user uuid)
returns table (
  deal_id uuid, side text,
  other_name text, other_username text, other_avatar text,
  venue_name text, start_date date, end_date date, works jsonb
)
language sql stable security definer set search_path = public
as $$
  select d.id,
         case when d.venue_id = p_user then 'venue' else 'artist' end,
         p.full_name, p.username, p.avatar_url,
         coalesce(nullif(c.venue_name, ''), vp.full_name),
         c.start_date, c.end_date,
         coalesce((
           select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'image', a.images[1]))
           from public.artworks a where a.id = any(d.artwork_ids)
         ), '[]'::jsonb)
  from public.deals d
  join public.contracts c on c.id = d.contract_id and c.executed_at is not null
  left join public.profiles p  on p.id  = case when d.venue_id = p_user then d.artist_id else d.venue_id end
  left join public.profiles vp on vp.id = d.venue_id
  where d.status = 'signed' and (d.venue_id = p_user or d.artist_id = p_user)
  order by c.start_date desc nulls last
  limit 60;
$$;

revoke all on function public.public_wall_history(uuid) from public;
grant execute on function public.public_wall_history(uuid) to anon, authenticated;
