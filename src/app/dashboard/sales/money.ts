// Shared helpers for the Sales pages.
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
export const CHANNELS: { key: Channel; label: string; hint: string }[] = [
  { key: "studio", label: "Studio", hint: "In my studio or at home" },
  { key: "venue", label: "Venue", hint: "At a venue, cafe or gallery" },
  { key: "online", label: "Online", hint: "Through my site or social media" },
  { key: "fair", label: "Fair", hint: "At a fair or market" },
  { key: "other", label: "Other", hint: "Somewhere else" },
];
export const channelLabel = (c?: string | null) => CHANNELS.find(x => x.key === c)?.label || "";
export const isWaiting = (s: Sale) => statusKey(s.status) === "pending";

export const SALE_STATUSES = ["Completed", "Pending", "Cancelled"] as const;
export const PAYMENT_METHODS = ["Bank transfer", "Cash", "Card", "PayPal", "Stripe", "Crypto", "Cheque", "Other"];
export const CURRENCIES = ["EUR", "USD", "GBP", "CZK", "CHF", "PLN", "SEK", "DKK", "NOK", "CAD", "AUD"];

export const isCompleted = (s: Sale) => (s.status || "").toLowerCase() === "completed";
export const statusKey = (s: string) => (s || "").toLowerCase();

/** The currency most of these rows use, so totals read in one currency. */
export function mainCurrency(rows: { currency?: string | null }[], fallback = "EUR"): string {
  const counts = new Map<string, number>();
  rows.forEach(r => { if (r.currency) counts.set(r.currency.toUpperCase(), (counts.get(r.currency.toUpperCase()) || 0) + 1); });
  let best = fallback, n = 0;
  counts.forEach((v, k) => { if (v > n) { best = k; n = v; } });
  return best;
}

export const net = (s: Sale) => (Number(s.sale_price) || 0) * (1 - (Number(s.commission_percentage) || 0) / 100);

export function fmtDay(d?: string | null) {
  return d ? new Date(d + (d.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
}
