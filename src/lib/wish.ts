// Places to ask: before cafés join, artists ask them for a wall.
// Every ask is a request we bring to the café, with the works the artist
// would hang there. Data: database/migrations/20261213_wish_places.sql.
import type { SupabaseClient } from "@supabase/supabase-js";
import { districtOf } from "@/lib/places";

export type WishStatus = "asks" | "talking" | "open";
export const STATUSES: WishStatus[] = ["asks", "talking", "open"];

export type WishPlace = {
  id: string; name: string; district: string | null; address: string | null; photos: string[];
  wall_m: number | null; tags: string[]; hours: string | null; on_wall_now: string | null; website: string | null;
  cafe_note: string | null; cafe_note_at: string | null; status: WishStatus; sort: number;
  found_by: string | null; finder_name: string | null; finder_username: string | null; venue_id: string | null;
  asks: number; faces: string[]; asked: boolean; my_works: string[]; skipped: boolean; created_at: string;
  /** Kept for later (Kasra 2026-12-16): likes it, no fitting work yet. */
  kept: boolean; keeps: number;
  /** An open deal I already have with this café (Dec 2026 testers: "did my offer even count?"). */
  offer?: MyOffer | null;
};

export type MyOffer = { deal: string; n: number; mine: boolean };

export type WallWork = { artwork_id: string; title: string; image: string; artist_name: string | null; artist_username: string | null; mine: boolean };

/** Published places with counts, plus what I did (asked, skipped). Null if it failed (SQL not run yet). */
export async function loadWish(sb: SupabaseClient): Promise<WishPlace[] | null> {
  const { data, error } = await sb.rpc("wish_feed");
  if (error) return null;
  const list = ((data || []) as WishPlace[]).map(p => ({ ...p, photos: p.photos || [], tags: p.tags || [], faces: (p.faces || []).filter(Boolean), my_works: p.my_works || [],
    kept: !!p.kept, keeps: p.keeps || 0 }));
  const offers = await myOffers(sb, list).catch(() => null);
  return offers ? list.map(p => ({ ...p, offer: offers.get(p.id) || null })) : list;
}

/** "Café Místo" and "Místo" are the same café: no accents, no café word. */
export const sameName = (s: string | null | undefined) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/\b(cafe|kavarna|coffee|espresso bar|bistro)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** My open deals with cafés, matched to places by the café's account or its name. */
async function myOffers(sb: SupabaseClient, list: WishPlace[]): Promise<Map<string, MyOffer> | null> {
  const { data: { session } } = await sb.auth.getSession();
  const me = session?.user.id;
  if (!me || !list.length) return null;
  const { data } = await sb.from("deals").select("id, venue_id, started_by, artwork_ids, status, updated_at").eq("artist_id", me).order("updated_at", { ascending: false });
  const open = ((data || []) as { id: string; venue_id: string; started_by: string; artwork_ids: string[] | null; status: string }[])
    .filter(d => d.status !== "declined" && d.status !== "withdrawn");
  if (!open.length) return null;
  const ids = Array.from(new Set(open.map(d => d.venue_id)));
  const { data: venues } = await sb.from("profiles").select("id, full_name").in("id", ids);
  const nameOf = new Map(((venues || []) as { id: string; full_name: string | null }[]).map(v => [v.id, sameName(v.full_name)]));
  const out = new Map<string, MyOffer>();
  for (const p of list) {
    const key = sameName(p.name);
    const d = open.find(x => (p.venue_id && x.venue_id === p.venue_id) || (!!key && nameOf.get(x.venue_id) === key));
    if (d) out.set(p.id, { deal: d.id, n: (d.artwork_ids || []).length, mine: d.started_by === me });
  }
  return out;
}

/** Places to ask, in the order the page shows them: every place that isn't
 *  open yet (asked and kept ones stay, marked), places I'm already in a deal
 *  with last, my own district first. No "Not for me" any more (Kasra
 *  2026-12-16: artists may change their mind). */
export const orderOf = (list: WishPlace[], district?: string | null) => {
  const all = list.filter(p => p.status !== "open");
  const deck = [...all.filter(p => !p.offer), ...all.filter(p => p.offer)];
  const mine = (p: WishPlace) => districtOf(p.district) === district;
  return district ? [...deck.filter(mine), ...deck.filter(p => !mine(p))] : deck;
};

/** Works from my latest ask, to pre-select next time. */
export async function lastAskWorks(sb: SupabaseClient, userId: string): Promise<string[]> {
  const { data } = await sb.from("wish_asks").select("artwork_ids").eq("artist_id", userId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return ((data as { artwork_ids?: string[] } | null)?.artwork_ids) || [];
}

export async function saveAsk(sb: SupabaseClient, placeId: string, userId: string, artworkIds: string[], note?: string | null) {
  const row = { place_id: placeId, artist_id: userId, artwork_ids: artworkIds };
  const words = (note || "").trim().slice(0, 300) || null;
  const res = await sb.from("wish_asks").upsert({ ...row, note: words }, { onConflict: "place_id,artist_id" });
  // Before 20261220_wish_note.sql has run there's no note column: ask without it.
  if (res.error && /note/.test(res.error.message || "")) return sb.from("wish_asks").upsert(row, { onConflict: "place_id,artist_id" });
  return res;
}

export async function takeBack(sb: SupabaseClient, placeId: string, userId: string) {
  return sb.from("wish_asks").delete().eq("place_id", placeId).eq("artist_id", userId);
}

export async function keepPlace(sb: SupabaseClient, placeId: string) {
  return sb.from("wish_keeps").upsert({ place_id: placeId }, { onConflict: "place_id,artist_id", ignoreDuplicates: true });
}

export async function unkeep(sb: SupabaseClient, placeId: string, userId: string) {
  return sb.from("wish_keeps").delete().eq("place_id", placeId).eq("artist_id", userId);
}

/** Tell admins an artist saw these places (once per artist, for the ask rate). */
export async function markSeen(sb: SupabaseClient, placeIds: string[]) {
  if (placeIds.length) await sb.rpc("wish_seen_mark", { p_places: placeIds.slice(0, 20) });
}

export async function loadWall(sb: SupabaseClient, placeId: string): Promise<WallWork[]> {
  const { data } = await sb.rpc("wish_wall", { p_place: placeId });
  return (data || []) as WallWork[];
}

/** The public page we show the café. */
export const pitchHref = (id: string) => `/wish/${id}`;
