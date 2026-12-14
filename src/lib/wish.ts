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
};

export type WallWork = { artwork_id: string; title: string; image: string; artist_name: string | null; artist_username: string | null; mine: boolean };

/** Published places with counts, plus what I did (asked, skipped). Null if it failed (SQL not run yet). */
export async function loadWish(sb: SupabaseClient): Promise<WishPlace[] | null> {
  const { data, error } = await sb.rpc("wish_feed");
  if (error) return null;
  return ((data || []) as WishPlace[]).map(p => ({ ...p, photos: p.photos || [], tags: p.tags || [], faces: (p.faces || []).filter(Boolean), my_works: p.my_works || [] }));
}

/** The deck: places I haven't asked or skipped yet. */
export const deckOf = (list: WishPlace[], district?: string | null) => {
  const deck = list.filter(p => !p.asked && !p.skipped && p.status !== "open");
  // My own district first (Dec 2026 tester fixes: "nothing in Praha 3?").
  const mine = (p: WishPlace) => districtOf(p.district) === district;
  return district ? [...deck.filter(mine), ...deck.filter(p => !mine(p))] : deck;
};

/** Works from my latest ask, to pre-select next time. */
export async function lastAskWorks(sb: SupabaseClient, userId: string): Promise<string[]> {
  const { data } = await sb.from("wish_asks").select("artwork_ids").eq("artist_id", userId).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return ((data as { artwork_ids?: string[] } | null)?.artwork_ids) || [];
}

export async function saveAsk(sb: SupabaseClient, placeId: string, userId: string, artworkIds: string[]) {
  await sb.from("wish_skips").delete().eq("place_id", placeId).eq("artist_id", userId);
  return sb.from("wish_asks").upsert({ place_id: placeId, artist_id: userId, artwork_ids: artworkIds }, { onConflict: "place_id,artist_id" });
}

export async function takeBack(sb: SupabaseClient, placeId: string, userId: string) {
  return sb.from("wish_asks").delete().eq("place_id", placeId).eq("artist_id", userId);
}

export async function skipPlace(sb: SupabaseClient, placeId: string) {
  return sb.from("wish_skips").upsert({ place_id: placeId }, { onConflict: "place_id,artist_id", ignoreDuplicates: true });
}

export async function unskip(sb: SupabaseClient, placeId: string, userId: string) {
  return sb.from("wish_skips").delete().eq("place_id", placeId).eq("artist_id", userId);
}

export async function loadWall(sb: SupabaseClient, placeId: string): Promise<WallWork[]> {
  const { data } = await sb.rpc("wish_wall", { p_place: placeId });
  return (data || []) as WallWork[];
}

/** The public page we show the café. */
export const pitchHref = (id: string) => `/wish/${id}`;
