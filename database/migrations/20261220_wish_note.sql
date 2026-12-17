-- Ask for a wall with a note (round 2 testers, Dec 2026: "the ask goes out
-- with no words"). An artist can add a short line for the café when they
-- ask. The café's page (/wish/<id>) shows the latest few notes next to the
-- count and the works. Safe to run more than once. Asks without a note keep
-- working; the app saves without the note until this has run.

alter table public.wish_asks add column if not exists note text;
do $$ begin
  alter table public.wish_asks add constraint wish_asks_note_len check (note is null or char_length(note) <= 300);
exception when duplicate_object then null; end $$;

-- Same as 20261214_audit_fixes.sql, plus notes: the 3 latest non-empty notes,
-- without names (the café sees what artists said, not who said it).
drop function if exists public.wish_pitch(uuid);
create or replace function public.wish_pitch(p_place uuid)
returns table(name text, district text, photo text, status text, asks integer, works integer, images text[], districts jsonb, notes text[])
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
                            where a.place_id = p.id group by 1 order by 2 desc limit 4) t), '[]'::jsonb),
         array(select btrim(a.note) from wish_asks a
                where a.place_id = p.id and nullif(btrim(a.note), '') is not null
                order by a.updated_at desc limit 3)
    from wish_places p
   where p.id = p_place and p.published;
$$;
revoke all on function public.wish_pitch(uuid) from public;
grant execute on function public.wish_pitch(uuid) to anon, authenticated;
