// Money and dates the Prague way (docs/ux handoff, sections 1 and 9).
// 12 500 Kč in both languages; 12. 12. 2026 in Czech, 12 Dec 2026 in English;
// always Europe/Prague time.
import type { Locale } from "@/lib/i18n";

export const TIME_ZONE = "Europe/Prague";

/** 12500 → "12 500 Kč". Whole korunas, a narrow no-break space between thousands. */
export function formatKc(amount: number | string | null | undefined): string | null {
  if (amount == null || amount === "") return null;
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  return new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(n);
}

/** A price in any currency. CZK always reads "12 500 Kč"; others use that currency's usual look. */
export function formatMoney(amount: number | string | null | undefined, currency?: string | null): string | null {
  const code = (currency || "CZK").trim().toUpperCase();
  if (code === "CZK") return formatKc(amount);
  if (amount == null || amount === "") return null;
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  try {
    return new Intl.NumberFormat(code === "EUR" ? "de-DE" : "en-US", { style: "currency", currency: code, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${n.toLocaleString("cs-CZ")} ${code}`;
  }
}

/** "≈ 500 €" hint for buyers whose phone isn't Czech. Rate is a rough guide, never a price. */
export function euroHint(czk: number, rate = 25): string {
  return `≈ ${Math.round(czk / rate).toLocaleString("de-DE")} €`;
}

function asDate(d: Date | string | number): Date {
  // A bare "2026-12-12" is a calendar day, not midnight UTC.
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, day, 12));
  }
  return d instanceof Date ? d : new Date(d);
}

/** cs: "12. 12. 2026" · en: "12 Dec 2026" */
export function formatDate(d: Date | string | number, locale: Locale = "cs"): string {
  const date = asDate(d);
  if (Number.isNaN(date.getTime())) return "";
  if (locale === "cs") {
    return new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: TIME_ZONE }).format(date);
  }
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE }).format(date);
}

/** 24-hour time in Prague: "18:30". */
export function formatTime(d: Date | string | number, locale: Locale = "cs"): string {
  if (Number.isNaN(asDate(d).getTime())) return "";
  return new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TIME_ZONE }).format(asDate(d));
}

/** A day in a list: en "Sat 12 Dec", cs "so 12. 12." */
export function formatDay(d: Date | string | number, locale: Locale = "cs"): string {
  const date = asDate(d);
  if (locale === "cs") {
    return new Intl.DateTimeFormat("cs-CZ", { weekday: "short", day: "numeric", month: "numeric", timeZone: TIME_ZONE }).format(date);
  }
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TIME_ZONE }).format(date).replace(",", "");
}

/** Short "when" for a list: time today, weekday this week, else the day. */
export function formatAgo(d: Date | string | number | null | undefined, locale: Locale = "cs"): string {
  if (d == null || d === "") return "";
  const date = asDate(d);
  if (Number.isNaN(date.getTime())) return "";
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return locale === "cs" ? "teď" : "now";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
  const that = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(date);
  if (today === that) return formatTime(date, locale);
  // Czech short days ("ne", "po") read as words, so this week says the whole day there.
  if (diff < 6 * 864e5) return new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", { weekday: locale === "cs" ? "long" : "short", timeZone: TIME_ZONE }).format(date);
  return new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", locale === "cs" ? { day: "numeric", month: "numeric", timeZone: TIME_ZONE } : { day: "numeric", month: "short", timeZone: TIME_ZONE }).format(date);
}

/** Prague hour now, for greetings. */
export function pragueHour(): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TIME_ZONE }).format(new Date()));
}

/** "20 Dec" / "20. 12." */
export const shortDay = (d: string, locale: string) =>
  new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", locale === "cs" ? { day: "numeric", month: "numeric", timeZone: "Europe/Prague" } : { day: "numeric", month: "short", timeZone: "Europe/Prague" }).format(new Date(d + (d.length === 10 ? "T12:00:00" : "")));

/** "80 × 60 × 4 cm" (width × height × depth), Czech with a decimal comma: "29,7 × 42 cm". Empty when no size. */
export function formatSize(w: unknown, h: unknown, d?: unknown, locale: Locale = "cs"): string {
  const nums = [w, h, d].map(x => (x == null || x === "" ? NaN : Number(x))).filter(x => Number.isFinite(x) && x > 0);
  if (!nums.length) return "";
  const show = (x: number) => (locale === "cs" ? String(x).replace(".", ",") : String(x));
  return `${nums.map(show).join(" × ")} cm`;
}
