// Shared helpers for the Sales pages.
import { translate, type Locale } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { formatDate } from "@/lib/format";
export type Sale = {
  id: string; user_id?: string; artwork_id?: string | null; buyer_name?: string | null; buyer_email?: string | null;
  sale_price: number | null; currency?: string | null; commission_percentage?: number | null;
  sale_date?: string | null; status: string; payment_method?: string | null; notes?: string | null;
  created_at?: string; artworks?: { id: string; title: string; images?: string[] | null } | null;
  client_id?: string | null; channel?: Channel | null; deal_id?: string | null;
  // Getting paid (reserved by a buyer on the public page)
  public_code?: string | null; reserved_until?: string | null; buyer_claimed_at?: string | null;
};

export type Channel = "studio" | "venue" | "online" | "fair" | "other";
export const CHANNELS: { key: Channel; label: MessageKey; hint: MessageKey }[] = [
  { key: "studio", label: "sf.ch_studio", hint: "sf.ch_studio_h" },
  { key: "venue", label: "sf.ch_venue", hint: "sf.ch_venue_h" },
  { key: "online", label: "sf.ch_online", hint: "sf.ch_online_h" },
  { key: "fair", label: "sf.ch_fair", hint: "sf.ch_fair_h" },
  { key: "other", label: "sf.ch_other", hint: "sf.ch_other_h" },
];
/** The channel's name in the reader's language, or the English one for CSV exports. */
export const channelLabel = (c?: string | null, locale: Locale = "en") => { const k = CHANNELS.find(x => x.key === c)?.label; return k ? translate(locale, k) : ""; };
export const isWaiting = (s: Sale) => statusKey(s.status) === "pending";

/** Stored as these English words; shown through their keys. */
export const SALE_STATUSES = ["Completed", "Pending", "Cancelled"] as const;
export const STATUS_KEY: Record<(typeof SALE_STATUSES)[number], MessageKey> = { Completed: "sf.st_completed", Pending: "sf.st_pending", Cancelled: "sf.st_cancelled" };
export const PAYMENT_METHODS = ["Bank transfer", "Cash", "Card", "Revolut", "PayPal", "Stripe", "Crypto", "Cheque", "Other"];
const PM_KEY: Record<string, MessageKey> = { "Bank transfer": "sf.pm_bank", Cash: "sf.pm_cash", Card: "sf.pm_card", Revolut: "sf.pm_revolut", PayPal: "sf.pm_paypal", Stripe: "sf.pm_stripe", Crypto: "sf.pm_crypto", Cheque: "sf.pm_cheque", Other: "sf.pm_other" };
export const paymentLabel = (m: string, locale: Locale) => PM_KEY[m] ? translate(locale, PM_KEY[m]) : m;
export const CURRENCIES = ["CZK", "EUR", "USD", "GBP", "CHF", "PLN", "SEK", "DKK", "NOK", "CAD", "AUD"];

export const isCompleted = (s: Sale) => (s.status || "").toLowerCase() === "completed";
export const statusKey = (s: string) => (s || "").toLowerCase();

/** The currency most of these rows use, so totals read in one currency. */
export function mainCurrency(rows: { currency?: string | null }[], fallback = "CZK"): string {
  const counts = new Map<string, number>();
  rows.forEach(r => { if (r.currency) counts.set(r.currency.toUpperCase(), (counts.get(r.currency.toUpperCase()) || 0) + 1); });
  let best = fallback, n = 0;
  counts.forEach((v, k) => { if (v > n) { best = k; n = v; } });
  return best;
}

export const net = (s: Sale) => (Number(s.sale_price) || 0) * (1 - (Number(s.commission_percentage) || 0) / 100);

export function fmtDay(d?: string | null, locale: Locale = "cs") {
  return d ? formatDate(d.length === 10 ? d : new Date(d), locale) : "";
}
