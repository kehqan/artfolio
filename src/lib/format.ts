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
  if (locale === "cs") {
    return new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: TIME_ZONE }).format(date);
  }
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE }).format(date);
}

/** 24-hour time in Prague: "18:30". */
export function formatTime(d: Date | string | number, locale: Locale = "cs"): string {
  return new Intl.DateTimeFormat(locale === "cs" ? "cs-CZ" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TIME_ZONE }).format(asDate(d));
}
