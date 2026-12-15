// One work on an artist's public site: /<username>/<work id> (Main frame P2).
// Built on the server and kept on the CDN for a minute, like the site.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { publicClient } from "@/lib/supabase/public";
import { loadSiteData } from "@/lib/site";
import WorkPage, { type PublicStop } from "./WorkPage";

export const revalidate = 60;
export async function generateStaticParams() { return []; }

const decode = (u: string) => { try { return decodeURIComponent(u); } catch { return u; } };
const load = cache(async (username: string, id: string) => {
  const d = await loadSiteData(publicClient(), { username });
  const work = d?.works.find(w => w.id === id);
  if (!d || !work) return null;
  // "Where it has been": only when the artist turned it on (places and dates, no numbers).
  const { data: journey } = await publicClient().rpc("public_journey", { p_artwork: id }).then(r => r, () => ({ data: null }));
  return { data: d, work, journey: (Array.isArray(journey) ? journey : []) as PublicStop[] };
});

type Params = { params: Promise<{ username: string; workId: string }> };

export async function generateMetadata(props: Params): Promise<Metadata> {
  const params = await props.params;
  const r = await load(decode(params.username), params.workId);
  if (!r) return { title: "Not found" };
  const name = r.data.profile.full_name || r.data.profile.username;
  const title = `${r.work.title} · ${name}`;
  return {
    title,
    description: (r.work.description || "").slice(0, 160) || [r.work.medium, r.work.year].filter(Boolean).join(", ") || `${name} on Artomango.`,
    openGraph: { title, images: r.work.images?.[0] ? [r.work.images[0]] : undefined },
  };
}

export default async function Page(props: Params) {
  const params = await props.params;
  const r = await load(decode(params.username), params.workId);
  if (!r) notFound();
  return <WorkPage data={r.data} work={r.work} journey={r.journey} />;
}
