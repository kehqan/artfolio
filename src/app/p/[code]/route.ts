// A promotion's own link (/p/CODE, also the QR as /P/CODE): count the visit,
// then open the work's page. Only the promotion and the hour are stored,
// nothing about the person (database/migrations/20261210_promotions.sql).
import { NextRequest, NextResponse } from "next/server";
import { publicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const code = (params.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  let to = "/explore";
  if (code) {
    try {
      const { data } = await publicClient().rpc("promo_go", { p_code: code });
      const d = data as { username?: string | null; artwork?: string } | null;
      if (d?.artwork) to = d.username ? `/${encodeURIComponent(d.username)}/${d.artwork}?via=${code}` : `/artwork/${d.artwork}/passport`;
    } catch { /* open Explore */ }
  }
  const res = NextResponse.redirect(new URL(to, request.url), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
