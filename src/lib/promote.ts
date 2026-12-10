// Promote: what an artist did to show a work, and what came of it.
// Tables and functions: database/migrations/20261210_promotions.sql.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MessageKey } from "@/i18n/en";

export const PROMO_KINDS = ["instagram", "story", "popup", "exhibition", "poster", "newsletter", "website", "other"] as const;
/** Where a share from Artomango went (asked after the share). */
export const SHARE_KINDS = ["instagram", "message", "newsletter", "other"] as const;
export type PromoKind = (typeof PROMO_KINDS)[number] | "message";

export type Promotion = {
  id: string; code: string; artwork_id: string; kind: PromoKind; source: "manual" | "share";
  happened_on: string; ends_on: string | null; place: string | null; photo_url: string | null; created_at: string;
};

export const kindKey = (k: PromoKind) => `pr.kind.${k}` as MessageKey;

/** The link (and QR) for a promotion. Upper case keeps the QR small. */
export function promoUrl(code: string, origin?: string) {
  const o = origin || (typeof window !== "undefined" ? window.location.origin : "https://artomango.com");
  return `${o}/p/${code}`;
}
export const promoQrUrl = (code: string, origin?: string) => promoUrl(code, origin).toUpperCase();

export type Ask = { id: string; name: string | null; buy: boolean; via: string | null; at: string };

export type JourneyData = {
  promos: Promotion[];
  labels: { id: string; code: string; place_name: string | null; place_city: string | null; starts_on: string | null; created_at: string }[];
  visits: Record<string, number>;
  scans: Record<string, number>;
  /** Visits + scans per week, keyed by the Monday (YYYY-MM-DD). */
  weeks: Record<string, number>;
  asks: Ask[];
};

export async function loadJourney(sb: SupabaseClient, workId: string): Promise<JourneyData> {
  const [p, l, j, c] = await Promise.all([
    sb.from("promotions").select("id,code,artwork_id,kind,source,happened_on,ends_on,place,photo_url,created_at")
      .eq("artwork_id", workId).order("happened_on", { ascending: false }).limit(200),
    sb.from("wall_labels").select("id,code,place_name,place_city,starts_on,created_at").eq("artwork_id", workId).limit(50),
    sb.rpc("work_journey", { p_artwork: workId }),
    sb.from("conversations").select("id,guest_name,created_at,context_meta,participant_a,participant_b")
      .eq("context_type", "artwork_inquiry").eq("context_id", workId).order("created_at", { ascending: false }).limit(20),
  ]);
  const jd = (j.data || {}) as { promos?: Record<string, number>; labels?: Record<string, number>; weeks?: Record<string, number> };
  const convos = (c.data || []) as { id: string; guest_name: string | null; created_at: string; context_meta: { buy?: boolean; promo?: string } | null; participant_a: string | null; participant_b: string | null }[];
  // Signed-in askers: their first names, when they have a profile.
  const ids = Array.from(new Set(convos.flatMap(x => [x.participant_a, x.participant_b]).filter(Boolean))) as string[];
  const names: Record<string, string> = {};
  if (ids.length) {
    const { data } = await sb.from("profiles").select("id,full_name,username").in("id", ids);
    (data || []).forEach((r: { id: string; full_name: string | null; username: string | null }) => { names[r.id] = r.full_name || r.username || ""; });
  }
  const { data: me } = await sb.auth.getUser();
  const asks: Ask[] = convos.map(x => {
    const other = x.participant_a === me.user?.id ? x.participant_b : x.participant_a;
    const name = x.guest_name || (other ? names[other] : "") || null;
    return { id: x.id, name: name ? name.split(" ")[0] : null, buy: !!x.context_meta?.buy, via: x.context_meta?.promo || null, at: x.created_at };
  });
  return {
    promos: (p.data || []) as Promotion[],
    labels: (l.data || []) as JourneyData["labels"],
    visits: num(jd.promos), scans: num(jd.labels), weeks: num(jd.weeks), asks,
  };
}

const num = (o?: Record<string, number>) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Number(v) || 0]));

/** Everything that happened, newest first, as journey steps. */
export type Step =
  | { type: "promo"; date: string; promo: Promotion; seen: number; asks: Ask[] }
  | { type: "wall"; date: string; label: JourneyData["labels"][number]; seen: number }
  | { type: "start"; date: string };

export function buildSteps(d: JourneyData, createdAt?: string | null): Step[] {
  const steps: Step[] = [
    ...d.promos.map(p => ({ type: "promo" as const, date: p.happened_on, promo: p, seen: d.visits[p.id] || 0, asks: d.asks.filter(a => a.via === p.code) })),
    ...d.labels.map(l => ({ type: "wall" as const, date: l.starts_on || l.created_at.slice(0, 10), label: l, seen: d.scans[l.id] || 0 })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  if (createdAt) steps.push({ type: "start", date: createdAt.slice(0, 10) });
  return steps;
}

export function totals(d: JourneyData) {
  const seen = Object.values(d.visits).reduce((s, n) => s + n, 0) + Object.values(d.scans).reduce((s, n) => s + n, 0);
  return { seen, asks: d.asks.length, buy: d.asks.filter(a => a.buy).length };
}

/** The last 6 Mondays (Prague), oldest first. */
export function lastWeeks(n = 6): string[] {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });
  const today = new Date(fmt.format(new Date()) + "T12:00:00Z");
  const dow = (today.getUTCDay() + 6) % 7;
  const monday = new Date(today.getTime() - dow * 864e5);
  return Array.from({ length: n }, (_, i) => new Date(monday.getTime() - (n - 1 - i) * 7 * 864e5).toISOString().slice(0, 10));
}
