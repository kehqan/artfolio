// src/app/api/og-preview/route.ts
// The title and cover of a pasted moodboard link (dashboard/mystore/BoardModal).
// Our server fetches a page someone typed in, so it goes through
// publicFetch (lib/server/public-fetch.ts): never our own network, redirects
// checked one by one, at most 512 KB read. The tags are read without
// backtracking regular expressions (lib/server/page-meta.ts).
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { publicFetch } from "@/lib/server/public-fetch";
import { readMeta } from "@/lib/server/page-meta";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024;

const empty = (status = 200) =>
  NextResponse.json({ title: null, description: null, image: null, siteName: null }, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: NextRequest) {
  // Signed-in users only, so this can't be used as an open proxy.
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = req.nextUrl.searchParams.get("url");
  if (!url || url.length > 2000) return NextResponse.json({ error: "Missing url" }, { status: 400 });

  let html = "";
  let finalUrl: URL;
  try {
    const page = await publicFetch(url, { accept: "text/html,application/xhtml+xml", maxBytes: MAX_BYTES });
    if (page.status < 200 || page.status >= 300 || !page.type.includes("html")) return empty();
    finalUrl = page.url;
    html = new TextDecoder().decode(page.body);
  } catch {
    // Unreachable, private or slow: the link still saves without a preview.
    return empty();
  }

  const { meta, title } = readMeta(html);
  const get = (...keys: string[]) => keys.map(k => meta.get(k)).find(Boolean) || "";

  const cap = (s: string, n: number) => (s ? s.slice(0, n) : null);
  let image = get("og:image", "twitter:image", "og:image:secure_url", "image");
  if (image) {
    try { image = new URL(image, finalUrl).toString(); } catch { image = ""; }
    if (!/^https?:\/\//i.test(image)) image = "";
  }

  return NextResponse.json(
    {
      title: cap(get("og:title", "title", "twitter:title") || title, 300),
      description: cap(get("og:description", "description", "twitter:description"), 1000),
      image: cap(image, 2000),
      siteName: cap(get("og:site_name", "site_name"), 200),
    },
    // Private: the answer is only for the signed-in person who asked.
    { headers: { "Cache-Control": "private, max-age=3600" } }
  );
}
