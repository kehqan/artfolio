// "Only me": a work the artist keeps off their public page, Explore and
// venues' browsing, while it stays in their own Works (Dec 2026 testers:
// "I want to add unfinished things without everyone seeing them").
// Stored in artworks.visibility_online = 'private' (column from the
// original schema; database/migrations/20261214_only_me.sql makes sure it
// is there). Its public work page answers "not found" too; a wall label
// already printed for it keeps working, since that work is on a real wall.

export const ONLY_ME = "private";

export const isOnlyMe = (w: { visibility_online?: string | null } | null | undefined) => w?.visibility_online === ONLY_ME;

/** PostgREST filter: works everyone may see. */
export const SHOWN = `visibility_online.is.null,visibility_online.neq.${ONLY_ME}`;

type Res<T> = { data: T | null; error: { message?: string; code?: string } | null };

/** Runs the query with the "shown" filter; if the column isn't there yet (SQL not run), runs it without. */
export async function shownOnly<T>(make: (filter: boolean) => PromiseLike<Res<T>>): Promise<Res<T>> {
  const r = await make(true);
  if (r.error && (r.error.code === "42703" || /visibility_online/.test(r.error.message || ""))) return make(false);
  return r;
}
