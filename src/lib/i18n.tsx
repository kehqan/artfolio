"use client";
// Czech and English, Prague first (docs/ux handoff, section 9).
// Locale order: the am_lang cookie (set by the CZ | EN switch), then the
// phone's language, then Czech. No library: two typed dictionaries.
//
//   const { t, locale, setLocale } = useT();
//   t("you.title")                 → "You" / "Vy"
//   t("nav.inbox_unread", { n: 3 }) → "Inbox, 3 unread"
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { en, type MessageKey } from "@/i18n/en";
import { cs } from "@/i18n/cs";

export type Locale = "cs" | "en";
const DICTS: Record<Locale, Record<MessageKey, string>> = { en, cs };
const COOKIE = "am_lang";
/** Public pages (an artist's site, a work page, a scanned label) keep the
 *  visitor's CZ | EN pick apart, so it never changes the app's language. */
const VIEW_COOKIE = "am_view_lang";

export function readLocaleCookie(name: string = COOKIE): Locale | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=(cs|en)\\b`));
  return (m?.[1] as Locale) || null;
}

/** The phone's language decides until the person picks one; Czech by default. */
export function detectLocale(): Locale {
  const saved = readLocaleCookie();
  if (saved) return saved;
  if (typeof navigator === "undefined") return "cs";
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const l of langs) {
    const base = (l || "").toLowerCase().slice(0, 2);
    if (base === "cs" || base === "sk") return "cs";
    if (base) return "en";
  }
  return "cs";
}

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const raw = DICTS[locale][key] ?? en[key] ?? key;
  return vars ? raw.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? showVar(locale, vars[k]) : `{${k}}`)) : raw;
}

/** Numbers passed into copy read the local way: Czech writes 3,5 m, not 3.5 m. */
function showVar(locale: Locale, v: string | number): string {
  if (typeof v === "number" && locale === "cs" && !Number.isInteger(v)) return String(v).replace(".", ",");
  return String(v);
}

/** Keys that come in plural forms: "<base>_one", "<base>_few" (Czech 2-4), "<base>_other". */
export type PluralBase = { [K in MessageKey]: K extends `${infer B}_other` ? B : never }[MessageKey];

export function translatePlural(locale: Locale, base: PluralBase, n: number, vars?: Record<string, string | number>): string {
  const cat = new Intl.PluralRules(locale === "cs" ? "cs-CZ" : "en-GB").select(n);
  const pick = (cat === "one" ? "_one" : cat === "few" ? "_few" : "_other");
  const key = (`${base}${pick}` in en ? `${base}${pick}` : `${base}_other`) as MessageKey;
  return translate(locale, key, { n, ...vars });
}

type Ctx = {
  locale: Locale;
  /** null until the person has picked one (then the phone decides). */
  chosen: Locale | null;
  setLocale: (l: Locale | null) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Plural: tn("works.count", 3) reads works.count_one / _few / _other, with {n}. */
  tn: (base: PluralBase, n: number, vars?: Record<string, string | number>) => string;
};

const I18nCtx = createContext<Ctx | null>(null);

/**
 * prefer: the language a page is written in (an artist's public site), used
 * on the server render and when the visitor hasn't picked one with the
 * CZ | EN switch. force: always start in it (the site editor's preview).
 */
export function I18nProvider({ children, prefer, force, visitor }: { children: ReactNode; prefer?: Locale; force?: boolean; visitor?: boolean }) {
  const cookie = visitor ? VIEW_COOKIE : COOKIE;
  // Without prefer: English on the server render (dashboard pages are client
  // pages behind sign-in), then the real locale right after mount.
  const [locale, setLoc] = useState<Locale>(prefer ?? (visitor ? "cs" : "en"));
  const [chosen, setChosen] = useState<Locale | null>(null);

  useEffect(() => {
    const saved = readLocaleCookie(cookie);
    setChosen(saved);
    if (visitor) setLoc(force && prefer ? prefer : saved ?? prefer ?? detectLocale());
    else setLoc(prefer && (force || !saved) ? prefer : detectLocale());
  }, [prefer, force, visitor, cookie]);

  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  const setLocale = useCallback((l: Locale | null) => {
    const year = 60 * 60 * 24 * 365;
    document.cookie = l ? `${cookie}=${l}; path=/; max-age=${year}; samesite=lax` : `${cookie}=; path=/; max-age=0; samesite=lax`;
    setChosen(l);
    setLoc(l ?? prefer ?? detectLocale());
  }, [prefer, cookie]);

  const value = useMemo<Ctx>(() => ({
    locale, chosen, setLocale,
    t: (key, vars) => translate(locale, key, vars),
    tn: (base, n, vars) => translatePlural(locale, base, n, vars),
  }), [locale, chosen, setLocale]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/** Shows its children in another language without touching the visitor's
 *  own choice (used by the admin widget library's EN | CS switch). */
export function LocaleOverride({ locale, children }: { locale: Locale; children: ReactNode }) {
  const outer = useT();
  const value = useMemo<Ctx>(() => ({
    ...outer, locale,
    t: (key, vars) => translate(locale, key, vars),
    tn: (base, n, vars) => translatePlural(locale, base, n, vars),
  }), [outer, locale]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/** Outside the provider (public pages for now) it answers in English. */
export function useT(): Ctx {
  return useContext(I18nCtx) || { locale: "en", chosen: null, setLocale: () => {}, t: (k, v) => translate("en", k, v), tn: (b, n, v) => translatePlural("en", b, n, v) };
}

/** A wall post's "how long" ("2 months", "6 weeks", "Ongoing", as stored) in the reader's language; other text as written. */
export function durationText(locale: Locale, s?: string | null): string {
  const v = (s || "").trim();
  if (/^ongoing$/i.test(v)) return translate(locale, "dur.ongoing");
  const m = v.match(/^(\d+)\s*(week|month)s?$/i);
  if (!m) return v;
  return translatePlural(locale, m[2].toLowerCase() === "week" ? "dur.week" : "dur.month", Number(m[1]));
}
