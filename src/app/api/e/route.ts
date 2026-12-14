// Usage counts from the browser (src/lib/analytics.ts), passed on to PostHog.
// Only the steps we name are accepted, small bodies only, and nothing about
// the request (IP address, cookies, headers) is passed on.
import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { analyticsOn, forward } from "@/lib/analytics-server";

const EVENTS = new Set([
  "$pageview", "$identify",
  "signed_up", "work_added", "wall_request_posted", "posted", "offer_sent",
  "agreement_sent", "agreement_signed", "buy_click", "buy_message_sent",
]);

// The only properties passed on, so nothing personal slips through by mistake.
const KEYS = new Set([
  "$lib", "$current_url", "$host", "$pathname", "$referring_domain", "$screen_width", "$viewport_width",
  "$process_person_profile", "$anon_distinct_id", "role",
  "via", "done", "where", "method", "kind", "works", "confirm_email", "how", "from", "n",
]);

// Reservation and claim codes in a path work like passwords: keep them out.
const scrub = (v: string) => v.replace(/\/(pay|c)\/[^/?#]+/gi, "/$1/:code");

function clean(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (!KEYS.has(k)) continue;
    if (typeof v === "string") out[k] = scrub(v).slice(0, 300);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
  }
  return out;
}

const noContent = () => new NextResponse(null, { status: 204 });

export async function POST(request: NextRequest) {
  if (!analyticsOn()) return noContent();
  const text = await request.text().catch(() => "");
  if (!text || text.length > 4000) return noContent();
  let body: { event?: unknown; distinct_id?: unknown; timestamp?: unknown; properties?: unknown };
  try { body = JSON.parse(text); } catch { return noContent(); }
  const { event, distinct_id, timestamp, properties } = body;
  if (typeof event !== "string" || !EVENTS.has(event)) return noContent();
  if (typeof distinct_id !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(distinct_id)) return noContent();
  const props = properties && typeof properties === "object" && !Array.isArray(properties) ? properties as Record<string, unknown> : {};
  waitUntil(forward({
    event, distinct_id,
    timestamp: typeof timestamp === "string" ? timestamp : new Date().toISOString(),
    properties: clean(props),
  }));
  return noContent();
}
