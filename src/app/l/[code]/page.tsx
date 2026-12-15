// The piece page behind a wall label's QR code: /l/<code>.
// In the order a visitor asks: what is it, where am I, can I have it, who
// made it, what's its story. No account needed to look.
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { publicClient } from "@/lib/supabase/public";
import { ButtonLink, EmptyState } from "@/components/ui";
import { Wordmark } from "@/components/brand/Wordmark";
import { loadBuyHosts } from "@/lib/buy";
import Guest from "./Guest";
import type { Page } from "./types";


// Built once and kept on the CDN for 30 s: a scan opens from the edge, and a
// change (sold, new dates) shows within half a minute.
export const revalidate = 30;
// No pages are built ahead; each is built on its first visit, then cached.
export async function generateStaticParams() { return []; }

// generateMetadata and the page share one database call.
const load = cache(async (code: string): Promise<Page | null> => {
  const clean = (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  if (!clean) return null;
  const { data } = await publicClient().rpc("label_page", { p_code: clean });
  const page = (data as Page | null) || null;
  if (page && page.label.sales === "price" && !page.label.sold) {
    page.buyHost = (await loadBuyHosts(publicClient(), [page.work.id]))[page.work.id] || null;
  }
  return page;
});

export async function generateMetadata(props: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const params = await props.params;
  const p = await load(params.code);
  if (!p) return { title: "Artwork" };
  const by = p.artist?.full_name ? ` by ${p.artist.full_name}` : "";
  return {
    title: `${p.work.title}${by}`,
    description: p.label.place_name ? `On view at ${p.label.place_name}.` : "On Artomango.",
    openGraph: { title: `${p.work.title}${by}`, images: p.work.images?.[0] ? [p.work.images[0]] : undefined },
    robots: { index: false },
  };
}

export default async function PiecePage(props: { params: Promise<{ code: string }> }) {
  const params = await props.params;
  const p = await load(params.code);
  if (!p) {
    return (
      <div className="min-h-screen bg-page">
        <Top />
        <main className="mx-auto max-w-[640px] px-4 py-16">
          <EmptyState title="This label isn't linked to a work"
            description="It may have been removed by the artist. You can still find art and artists near you on Artomango."
            action={<ButtonLink href="/explore" variant="secondary">Explore Artomango</ButtonLink>} />
        </main>
      </div>
    );
  }

  return <Guest p={p} />;
}

function Top() {
  return (
    <header className="border-b-hair border-line bg-surface">
      <div className="mx-auto flex h-14 max-w-[1080px] items-center justify-between px-4 sm:px-6">
        <Wordmark />
        <Link href="/explore" className="font-ui text-label font-semibold text-fg-2 hover:text-fg">Explore art</Link>
      </div>
    </header>
  );
}

