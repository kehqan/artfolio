// Every kind of art, not only paintings (round 2 testers: a ceramicist and a
// printmaker). One place that knows whether a work is an object (stands on a
// shelf: weight, diameter, a set) or a print (an edition: numbered or open,
// signed, artist's proofs), and writes its size and edition the same way on
// every screen. The fields come from database/migrations/20261221_art_kinds.sql
// and are all optional.
import { mediumKey } from "@/lib/medium";
import { en } from "@/i18n/en";
import { cs } from "@/i18n/cs";

// Plain dictionary lookups (not lib/i18n, a client module): these lines are
// also written on the server (public site, certificates).
type Locale = "cs" | "en";
type Key = keyof typeof en;
function translate(locale: Locale, key: Key, vars: Record<string, string | number> = {}): string {
  const s = String((locale === "cs" ? (cs as Record<string, string>)[key] : undefined) ?? en[key]);
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
function translatePlural(locale: Locale, base: string, count: number): string {
  const cat = new Intl.PluralRules(locale === "cs" ? "cs-CZ" : "en-GB").select(count);
  const key = (`${base}_${cat}` in en ? `${base}_${cat}` : `${base}_other`) as Key;
  return translate(locale, key, { n: count });
}

export type KindFields = {
  medium?: string | null; art_type?: string | null;
  width_cm?: number | null; height_cm?: number | null; depth_cm?: number | null;
  diameter_cm?: number | null; weight_kg?: number | null; set_of?: number | null;
  edition_total?: number | null; editions_sold?: number | null; edition_open?: boolean | null;
  edition_ap?: number | null; print_signed?: boolean | null; series?: string | null;
};

const OBJECT_KEYS = new Set(["add.m_ceramics", "add.m_sculpture", "add.m_glass"]);

/** Stands on a shelf or a plinth rather than hanging. */
export const isObject = (w: KindFields) => OBJECT_KEYS.has(mediumKey(w.medium) || "") || !!w.diameter_cm || !!w.weight_kg || (w.set_of ?? 0) > 1;
/** Comes in an edition. */
export const isPrint = (w: KindFields) => w.art_type === "print";

const n = (x: unknown) => (x == null || x === "" ? NaN : Number(x));
const show = (x: number, locale: Locale) => (locale === "cs" ? String(x).replace(".", ",") : String(x));

/**
 * The size the way people read it: "40 × 50 cm" for a picture,
 * "18 × 32 × 16,5 cm (š × v × h)" for an object, "⌀ 30 × 12 cm" for a bowl,
 * then the weight and the set ("2,5 kg · sada 3 ks").
 */
export function workSize(w: KindFields, locale: Locale = "cs", opts: { extras?: boolean } = { extras: true }): string {
  const parts: string[] = [];
  const dia = n(w.diameter_cm), wd = n(w.width_cm), ht = n(w.height_cm), dp = n(w.depth_cm);
  if (dia > 0) parts.push(`⌀ ${show(dia, locale)}${ht > 0 ? ` × ${show(ht, locale)}` : ""} cm`);
  else {
    const nums = [wd, ht, dp].filter(x => x > 0);
    if (nums.length) parts.push(`${nums.map(x => show(x, locale)).join(" × ")} cm${nums.length === 3 ? ` (${translate(locale, "kind.whd")})` : ""}`);
  }
  if (opts.extras !== false) {
    const kg = n(w.weight_kg);
    if (kg > 0) parts.push(`${show(kg, locale)} kg`);
    if ((w.set_of ?? 0) > 1) parts.push(translate(locale, "kind.set_of", { n: w.set_of! }));
  }
  return parts.join(" · ");
}

/** "Edition of 40 · signed · 4 AP" or "Open edition · signed". Empty for a one-off. */
export function editionLine(w: KindFields, locale: Locale = "cs"): string {
  if (!isPrint(w)) return "";
  const parts: string[] = [];
  if (w.edition_open) parts.push(translate(locale, "kind.open_edition"));
  else if ((w.edition_total ?? 0) > 1) parts.push(translate(locale, "kind.edition_of", { n: w.edition_total! }));
  else return "";
  return [...parts, ...editionExtras(w, locale)].join(" · ");
}

/** Only "signed" and the artist's proofs, for where the edition size is already shown. */
export function editionExtras(w: KindFields, locale: Locale = "cs"): string[] {
  if (!isPrint(w)) return [];
  const parts: string[] = [];
  if (w.print_signed) parts.push(translate(locale, "kind.signed"));
  if ((w.edition_ap ?? 0) > 0) parts.push(translatePlural(locale, "kind.ap", w.edition_ap!));
  return parts;
}
