// A Buy button: count the tap, then open the artist's own shop link.
// Stored: the work, where the tap came from and the hour. Nothing about the
// person (database/migrations/20261126_artist_value.sql, lib/buy.ts).
// No link, or the work is sold: open the piece on Artomango instead.
// Well-known shops open straight away. Any other site gets a short "You're
// leaving Artomango for <site>" page first (./leave), so an artomango.com
// link can't quietly send someone to a look-alike page.
import { NextRequest, NextResponse } from "next/server";
import { publicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

// Shops and payment pages people know. Subdomains count too (shop.etsy.com).
const KNOWN = [
  "etsy.com", "saatchiart.com", "artfinder.com", "singulart.com", "artsy.net", "artmajeur.com", "society6.com",
  "myshopify.com", "shop.app", "bigcartel.com", "gumroad.com", "ko-fi.com", "patreon.com", "square.link", "squareup.com",
  "buy.stripe.com", "checkout.stripe.com", "paypal.com", "paypal.me", "revolut.me", "aukro.cz", "vinted.cz", "fler.cz",
];
const known = (host: string) => KNOWN.some(k => host === k || host.endsWith(`.${k}`));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = params.id || "";
  const from = request.nextUrl.searchParams.get("from") || "other";
  const code = (request.nextUrl.searchParams.get("l") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const back = code ? `/l/${code}` : UUID.test(id) ? `/artwork/${id}/passport` : "/explore";
  if (!UUID.test(id)) return NextResponse.redirect(new URL(back, request.url), 302);

  let link: string | null = null;
  try {
    const { data } = await publicClient().rpc("buy_go", { p_artwork: id, p_source: from, p_code: code || null });
    link = typeof data === "string" ? data : null;
  } catch { /* fall back to the piece */ }

  if (!link || !/^https:\/\//i.test(link)) return NextResponse.redirect(new URL(back, request.url), 302);
  let host = "";
  try { host = new URL(link).hostname.toLowerCase().replace(/^www\./, ""); } catch { /* checked above */ }
  if (!known(host)) {
    const leave = new URL(`/b/${id}/leave`, request.url);
    leave.searchParams.set("to", link);
    leave.searchParams.set("back", back);
    const res = NextResponse.redirect(leave, 302);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  const res = NextResponse.redirect(link, 302);
  // Shops see that the visitor came from Artomango, not which page.
  res.headers.set("Referrer-Policy", "origin");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
