// Admin panel data: people and works, read with the admin's own session.
// The database decides (RLS, is_admin()); these only shape what comes back.
import type { SupabaseClient } from "@supabase/supabase-js";

export type Person = {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string | null;
  avatar_url: string | null;
  location: string | null;
  created_at: string;
  email?: string | null;
  last_sign_in_at?: string | null;
  works?: number;
  hidden_works?: number;
  deals?: number;
  signed_deals?: number;
  sales?: number;
  labels?: number;
};

export type AdminWork = {
  id: string;
  title: string | null;
  images: string[] | null;
  price: number | null;
  currency: string | null;
  status: string | null;
  medium: string | null;
  created_at: string;
  user_id: string;
  visibility_online?: string | null;
  hidden_by_admin?: string | null;
  hidden_note?: string | null;
};

export type RoleKey = "artist" | "venue" | "curator" | "admin";

/** The roles a person can have, as Kasra says them. "gallery" is an old venue. */
export const ROLES: { key: Exclude<RoleKey, "admin">; name: string; plural: string }[] = [
  { key: "artist", name: "Artist", plural: "Artists" },
  { key: "venue", name: "Venue", plural: "Venues" },
  { key: "curator", name: "Curator", plural: "Curators" },
];

export function roleOf(r: string | null | undefined): RoleKey {
  if (r === "venue" || r === "gallery") return "venue";
  if (r === "curator" || r === "admin") return r;
  return "artist";
}
export const roleName = (r: string | null | undefined) => roleOf(r) === "admin" ? "Admin" : ROLES.find(x => x.key === roleOf(r))?.name || "Artist";

export const nameOf = (p: Pick<Person, "full_name" | "username">) => p.full_name?.trim() || p.username || "No name yet";

/** Missing function or column: the SQL for this panel hasn't been run yet. */
export const notRunYet = (e: { code?: string; message?: string } | null | undefined) =>
  !!e && (e.code === "42883" || e.code === "42703" || e.code === "PGRST202" || e.code === "PGRST204" || /admin_people|hidden_by_admin|hidden_note/.test(e.message || ""));

export const SQL_FILE = "database/migrations/20261218_admin_panel.sql";

/**
 * Everyone, newest first. With the admin SQL run this carries email, last
 * sign-in and works counts; before that it falls back to profiles alone.
 */
export async function loadPeople(sb: SupabaseClient, id?: string): Promise<{ people: Person[]; full: boolean }> {
  const r = await sb.rpc("admin_people", id ? { p_id: id } : {});
  if (!r.error) return { people: (r.data || []) as Person[], full: true };
  let q = sb.from("profiles").select("id, full_name, username, role, avatar_url, location, created_at").order("created_at", { ascending: false });
  if (id) q = q.eq("id", id);
  const { data } = await q.limit(2000);
  return { people: (data || []) as Person[], full: false };
}

const WORK_COLS = "id, title, images, price, currency, status, medium, created_at, user_id, visibility_online";

/** Works with the hidden columns when they exist, without them before the SQL is run. */
export async function loadWorks(sb: SupabaseClient, opts: { user?: string; limit?: number } = {}): Promise<{ works: AdminWork[]; canHide: boolean }> {
  const run = (cols: string) => {
    let q = sb.from("artworks").select(cols).order("created_at", { ascending: false }).limit(opts.limit ?? 600);
    if (opts.user) q = q.eq("user_id", opts.user);
    return q;
  };
  const a = await run(`${WORK_COLS}, hidden_by_admin, hidden_note`);
  if (!a.error) return { works: (a.data || []) as unknown as AdminWork[], canHide: true };
  const b = await run(WORK_COLS);
  return { works: (b.data || []) as unknown as AdminWork[], canHide: false };
}

export const isHidden = (w: AdminWork) => !!w.hidden_by_admin;
export const isOnlyMe = (w: AdminWork) => w.visibility_online === "private";
export const isSold = (w: AdminWork) => /sold/i.test(w.status || "");

/** Hide a work from everyone but its artist, or show it again. */
export async function setHidden(sb: SupabaseClient, ids: string[], hide: boolean, note?: string) {
  return sb.from("artworks")
    .update(hide ? { hidden_by_admin: new Date().toISOString(), hidden_note: note?.trim() || null } : { hidden_by_admin: null, hidden_note: null })
    .in("id", ids);
}
