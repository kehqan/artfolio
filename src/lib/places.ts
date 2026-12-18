// "Where can my work go?" helpers, shared by Home, the Looking for art page,
// the offer sheet and the public "Art available near you" page.
import { workSize } from "@/lib/art-kind";
import { formatSize } from "@/lib/format";
import { formatPrice } from "@/lib/artwork-stage";

export type WallTerms = "sale" | "loan" | "either";

export const WALL_LABEL: Record<WallTerms, string> = {
  either: "For sale or on loan",
  sale: "For sale",
  loan: "On loan only",
};

export type PlaceArtwork = {
  id: string; title: string; images?: string[] | null; medium?: string | null;
  width_cm?: number | null; height_cm?: number | null; depth_cm?: number | null;
  price?: number | null; currency?: string | null; status?: string | null;
  wall_terms?: WallTerms | null; user_id?: string; sale_method?: string | null;
};

/** Prague neighbourhoods people write instead of the city, with their district. */
const PRAGUE_AREAS: Record<string, number> = {
  "stare mesto": 1, "josefov": 1, "mala strana": 1, "hradcany": 1, "nove mesto": 1,
  "vinohrady": 2, "vysehrad": 2, "nusle": 2,
  "zizkov": 3, "jarov": 3,
  "pankrac": 4, "krc": 4, "michle": 4, "branik": 4, "podoli": 4, "modrany": 12,
  "smichov": 5, "kosire": 5, "jinonice": 5, "radlice": 5, "barrandov": 5, "zlichov": 5,
  "dejvice": 6, "bubenec": 6, "brevnov": 6, "stresovice": 6, "veleslavin": 6, "vokovice": 6, "liboc": 6, "ruzyne": 6, "sarka": 6,
  "holesovice": 7, "letna": 7, "troja": 7,
  "karlin": 8, "liben": 8, "kobylisy": 8, "bohnice": 8, "cimice": 8,
  "vysocany": 9, "prosek": 9, "letnany": 18,
  "vrsovice": 10, "strasnice": 10, "zabehlice": 10, "malesice": 10,
  "chodov": 11, "haje": 11, "stodulky": 13, "cerny most": 14,
};

/** "Prague, Czech Republic" → "Prague". "Holešovice, Praha 7" → "Praha" (not "Holešovice").
 *  Profiles keep a free-text location, so a Prague neighbourhood or district still means Prague. */
export function cityOf(location?: string | null): string {
  const parts = (location || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!parts.length) return "";
  const prague = parts.find(x => /^(praha|prague)\b/i.test(norm(x)));
  if (prague) return /^prague/i.test(norm(prague)) ? "Prague" : "Praha";
  if (parts.some(x => PRAGUE_AREAS[norm(x)] != null)) return "Praha";
  return parts[0];
}

/** "Praha 7" for "Holešovice", "Prague 7", "Letná, Praha" or "Praha 7 - Holešovice"; null when unknown. */
export function districtOf(where?: string | null): string | null {
  const w = norm(where);
  if (!w) return null;
  const m = /\b(?:praha|prague|p)\s*-?\s*(\d{1,2})\b/.exec(w);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 22) return `Praha ${Number(m[1])}`;
  for (const [area, n] of Object.entries(PRAGUE_AREAS)) if (w.includes(area)) return `Praha ${n}`;
  return null;
}

/** District chips in order: Praha 1, Praha 2, … Praha 10. */
export const districtSort = (a: string, b: string) => Number(a.replace(/\D/g, "")) - Number(b.replace(/\D/g, ""));

/** Loose match so "Praha", "Prague 7" and "Prague, CZ" all count as Prague. */
export function sameCity(where?: string | null, city?: string | null): boolean {
  const c = norm(city);
  if (!c) return false;
  const w = norm(where);
  if (!w) return false;
  if (w.includes(c) || (ALIASES[c] || []).some(a => w.includes(a))) return true;
  // "Holešovice" is Prague too.
  return (c === "praha" || c === "prague") && districtOf(where) != null;
}
const norm = (s?: string | null) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const ALIASES: Record<string, string[]> = {
  prague: ["praha"], praha: ["prague"], vienna: ["wien"], wien: ["vienna"],
  munich: ["munchen"], munchen: ["munich"], brno: [], cologne: ["koln"], koln: ["cologne"],
};

export const isSold = (a: PlaceArtwork) => (a.status || "").toLowerCase() === "sold";

/** The price question is answered: a price, lending, "On request" or "Not for sale". */
export const priceAnswered = (a: PlaceArtwork) =>
  a.price != null || a.wall_terms === "loan" || ["price_on_request", "not_for_sale"].includes(a.sale_method || "");

/** A work a venue could say yes to: a photo, a size, and a price or lending. */
export function wallReady(a: PlaceArtwork): boolean {
  if (isSold(a)) return false;
  const photo = !!a.images?.length;
  const size = !!(a.width_cm && a.height_cm);
  const terms = priceAnswered(a);
  return photo && size && terms;
}

/** What's still missing before a work is ready, in plain words. */
export function missingForWall(a: PlaceArtwork): string[] {
  const out: string[] = [];
  if (!a.images?.length) out.push("a photo");
  if (!(a.width_cm && a.height_cm)) out.push("its size");
  // "On request" and "Not for sale" are answers too (round 2 testers: Works kept asking for a price).
  if (!priceAnswered(a)) out.push("a price");
  return out;
}

const NEED_KEY: Record<string, "need.photo" | "need.size" | "need.price"> = { "a photo": "need.photo", "its size": "need.size", "a price": "need.price" };

/** missingForWall() in the reader's language, joined the way people say it ("a photo and its size"). */
export function needText(missing: string[], t: (k: "need.photo" | "need.size" | "need.price") => string, locale: "cs" | "en"): string {
  const words = missing.map(m => (NEED_KEY[m] ? t(NEED_KEY[m]) : m));
  return new Intl.ListFormat(locale === "cs" ? "cs-CZ" : "en-GB", { type: "conjunction" }).format(words);
}

export function sizeLine(a: PlaceArtwork, locale: "cs" | "en" = "cs"): string | null {
  if (!a.width_cm || !a.height_cm) return null;
  return workSize(a, locale) || formatSize(a.width_cm, a.height_cm, null, locale);
}

/** "80 × 60 cm · Oil · €1,800" or "… · Available to lend". */
export function workLine(a: PlaceArtwork): string {
  const price = a.wall_terms === "loan" ? "Available to lend" : formatPrice(a.price, a.currency);
  return [sizeLine(a), a.medium, price].filter(Boolean).join(" · ");
}

/** URL slug for a city: "České Budějovice" → "ceske-budejovice". */
export function citySlug(city: string): string {
  return norm(city).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
