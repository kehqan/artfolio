"use client";
// Home's "your turn" card for artists (handoff AR-HOME): the one thing worth
// doing now. In order of what matters most:
//   1. A venue is waiting on you (sign an agreement, answer a request).
//   2. Get a first work in, and get it ready to place.
//   3. Open a ready work to a wall (one tap, right here).
//   4. Give your site a look.
//   5. Places near you are looking for art: offer a work.
//   6. All done: share your site.
// useArtistHome() loads everything once; Home's rows read the same state.
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Hand, ImagePlus, MapPin, Palette, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { type FeedItem, isLive, isPast, loadFeed, wantsArt } from "@/app/dashboard/scene/feed";
import { type PlaceArtwork, cityOf, isSold, sameCity, wallReady } from "@/lib/places";
import { type DealView, dealLink, isClosed, loadDeals } from "@/lib/deals";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import { NextStepCard, type Progress } from "./NextStepCard";
import { useKept, useRefresh } from "@/lib/kept";

export type ArtistHomeState = {
  me: string; name: string; city: string; username: string | null;
  works: PlaceArtwork[]; near: FeedItem[]; deals: DealView[];
  unsigned: string[];  // contract ids still waiting for my signature
  hasSite: boolean;
  /** Buyers holding a work (Getting paid); claimed first. */
  holds: { id: string; claimed: boolean; title: string; image: string | null }[];
};

export function useArtistHome() {
  // Kept across tab switches (lib/kept): Home opens with what it showed last.
  const [s, setS] = useKept<ArtistHomeState | null>("home:artist", null);
  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const [{ data: prof }, { data: works }, feed, deals, { data: site }] = await Promise.all([
      sb.from("profiles").select("full_name, location, username").eq("id", user.id).single(),
      sb.from("artworks").select("id,title,images,medium,width_cm,height_cm,depth_cm,price,currency,status,wall_terms,user_id,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
      loadFeed(sb, user.id).catch(() => [] as FeedItem[]),
      loadDeals(sb, user.id).catch(() => null),
      sb.from("store_settings").select("user_id").eq("user_id", user.id).maybeSingle(),
    ]);
    const hr = await sb.from("sales").select("id,buyer_claimed_at,artworks(title,images)").eq("user_id", user.id).eq("status", "Pending").not("public_code", "is", null);
    const holds = hr.error ? [] : ((hr.data || []) as any[])
      .map(h => ({ id: h.id as string, claimed: !!h.buyer_claimed_at, title: h.artworks?.title || "", image: h.artworks?.images?.[0] ?? null }))
      .sort((a, b) => Number(b.claimed) - Number(a.claimed));
    const city = cityOf(prof?.location);
    const list = deals || [];
    const contracts = list.filter(d => d.status === "agreement_sent" && d.contract_id).map(d => d.contract_id!) as string[];
    const unsigned = new Set<string>();
    if (contracts.length) {
      const { data: cs } = await sb.from("contracts").select("id,status,initiator_id,initiator_signed_at,counterparty_signed_at").in("id", contracts);
      (cs || []).forEach((c: any) => {
        if (c.status === "cancelled") return;
        const mine = c.initiator_id === user.id ? c.initiator_signed_at : c.counterparty_signed_at;
        if (!mine) unsigned.add(c.id);
      });
    }
    setS({
      me: user.id, name: (prof?.full_name || "").trim().split(/\s+/)[0] || "", city, username: prof?.username || null,
      works: ((works || []) as PlaceArtwork[]).filter(a => !isSold(a) && (a.status || "") !== "archived"),
      near: feed.filter(i => i.userId !== user.id && isLive(i) && !isPast(i) && wantsArt(i) && !!city && sameCity(i.where, city)),
      deals: list, unsigned: Array.from(unsigned), hasSite: !!site, holds,
    });
  }, [setS]);
  const reload = useRefresh("home:artist", load);
  return { s, reload };
}

/** Deals where the next move is mine: an agreement to sign, a request to answer. */
export function myTurn(s: ArtistHomeState) {
  const live = s.deals.filter(d => !isClosed(d));
  const toSign = live.filter(d => d.status === "agreement_sent" && d.contract_id && s.unsigned.includes(d.contract_id));
  const asked = live.filter(d => d.status === "sent" && d.started_by !== s.me);
  return { toSign, asked, count: toSign.length + asked.length };
}

export function ArtistNextStep({ s, reload }: { s: ArtistHomeState | null; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const { toast } = useJourney();
  const { t } = useT();

  if (!s) return <div aria-hidden className="h-[220px] animate-pulse rounded-card border-hair border-line bg-surface" />;

  const missing = (w: PlaceArtwork) => {
    const out: string[] = [];
    if (!w.images?.length) out.push(t("next.missing_photo"));
    if (!(w.width_cm && w.height_cm)) out.push(t("next.missing_size"));
    if (w.wall_terms !== "loan" && w.price == null) out.push(t("next.missing_price"));
    return out.join(t("next.and"));
  };

  const ready = s.works.filter(wallReady);
  const open = ready.filter(w => !!w.wall_terms);
  const progress: Progress = [
    { label: t("next.first_cta"), done: s.works.length > 0 },
    { label: t("works.g.available"), done: ready.length > 0 },
    { label: t("next.opened"), done: open.length > 0 },
    { label: t("you.site"), done: s.hasSite },
  ];
  const showProgress = progress.every(p => p.done) ? undefined : progress;

  async function openToWall(ids: string[]) {
    setBusy(true);
    const { error } = await createClient().from("artworks").update({ wall_terms: "either" }).in("id", ids).eq("user_id", s!.me);
    setBusy(false);
    if (error) { toast({ title: t("common.try_again"), tone: "plain" }); return; }
    toast({ title: t("next.opened"), body: t("next.opened_body"), action: { label: t("next.who"), href: "/dashboard/places" } });
    reload();
  }

  async function share() {
    if (!s?.username) return;
    const url = `${window.location.origin}/${s.username}`;
    try {
      if (navigator.share) { await navigator.share({ url }); return; }
      await navigator.clipboard.writeText(url);
      toast({ title: t("common.copied"), body: url.replace(/^https?:\/\//, "") });
    } catch { /* closed the share sheet */ }
  }

  // ── 0. A buyer says they paid, or is holding a work ──
  const hold = s.holds?.[0];
  if (hold) {
    return <NextStepCard tone="mango" eyebrow={t("next.your_turn")} image={hold.image}
      title={hold.claimed ? t("next.paid_title", { work: hold.title }) : t("next.held_title", { work: hold.title })}
      line={hold.claimed ? t("next.paid_line") : t("next.held_line")}
      primary={{ label: hold.claimed ? t("next.paid_cta") : t("next.held_cta"), href: "/dashboard/sales" }} />;
  }

  // ── 1. Someone is waiting on you ──
  const turn = myTurn(s);
  const tag = turn.count > 1 ? `${t("next.your_turn")} · ${t("next.of", { i: 1, n: turn.count })}` : t("next.your_turn");
  const toSign = turn.toSign[0];
  if (toSign) {
    const terms = toSign.terms?.duration ? ` · ${toSign.terms.duration}` : "";
    return <NextStepCard tone="mango" eyebrow={tag} image={toSign.works[0]?.images?.[0] ?? null}
      title={t("next.sign_title", { name: toSign.other?.full_name || "—" })}
      line={toSign.works[0] ? `${toSign.works[0].title}${terms}` : t("next.sign_line")}
      primary={{ label: t("next.sign_cta"), href: `/dashboard/contracts/${toSign.contract_id}` }} />;
  }
  const asked = turn.asked[0];
  if (asked) {
    const n = asked.artwork_ids.length;
    return <NextStepCard tone="mango" eyebrow={tag} image={asked.works[0]?.images?.[0] ?? null}
      title={t("next.ask_title", { name: asked.other?.full_name || "—", work: n === 1 ? (asked.works[0]?.title || "") : t("next.ask_many", { n }) })}
      line={t("next.ask_line")}
      primary={{ label: t("next.ask_cta"), href: dealLink(asked.id) }} />;
  }

  // ── 2. A first work, ready to place ──
  if (s.works.length === 0) {
    return <NextStepCard icon={<ImagePlus size={24} aria-hidden />} progress={showProgress}
      title={t("next.first_title")} line={t("next.first_line")}
      primary={{ label: t("next.first_cta"), href: "/dashboard/artworks/new" }} />;
  }
  if (ready.length === 0) {
    const w = s.works[0];
    return <NextStepCard image={w.images?.[0] ?? null} progress={showProgress}
      title={t("next.finish_title", { work: w.title || t("works.untitled") })}
      line={t("next.finish_line", { what: missing(w) })}
      primary={{ label: t("next.finish_cta"), href: `/dashboard/artworks/new?finish=${w.id}` }} />;
  }

  // ── 3. Open to a wall, in one tap ──
  if (open.length === 0) {
    const ids = ready.slice(0, 6).map(w => w.id);
    return <NextStepCard image={ready[0].images?.[0] ?? null} progress={showProgress}
      title={ready.length === 1 ? t("next.open_one", { work: ready[0].title }) : t("next.open_many", { n: ready.length })}
      line={t("next.open_line")}
      primary={{ label: t("next.open_cta"), onClick: () => openToWall(ids), busy }}
      secondary={{ label: t("next.choose"), href: "/dashboard/works" }} />;
  }

  // ── 4. Your site ──
  if (!s.hasSite) {
    return <NextStepCard icon={<Palette size={24} aria-hidden />} progress={showProgress}
      title={t("next.site_title")} line={t("next.site_line")}
      primary={{ label: t("next.site_cta"), href: "/dashboard/site" }} />;
  }

  // ── 5. Places looking for art ──
  const offered = new Set(s.deals.filter(d => d.started_by === s.me && !isClosed(d)).map(d => d.venue_id));
  const fresh = s.near.filter(i => !offered.has(i.userId));
  if (fresh.length > 0) {
    return <NextStepCard tone="mango" icon={<MapPin size={24} aria-hidden />}
      title={t("next.near_title", { n: fresh.length, city: s.city })}
      line={`${fresh.slice(0, 2).map(i => i.poster?.full_name).filter(Boolean).join(", ")}. ${t("next.near_line")}`}
      primary={{ label: t("next.near_cta"), href: "/dashboard/places" }} />;
  }

  // ── Waiting on others ──
  const mine = s.deals.filter(d => !isClosed(d) && d.started_by === s.me && d.status === "sent");
  if (mine.length > 0) {
    return <NextStepCard eyebrow={t("next.waiting")} icon={<Hand size={24} aria-hidden />}
      title={mine.length === 1 ? t("next.out_one", { name: mine[0].other?.full_name || "—" }) : t("next.out_many", { n: mine.length })}
      line={t("next.out_line")}
      primary={{ label: t("next.out_cta"), href: "/dashboard/inbox/deals" }} />;
  }

  // ── 6. All set ──
  return <NextStepCard icon={s.username ? <CheckCircle2 size={24} aria-hidden /> : <Share2 size={24} aria-hidden />}
    title={t("next.ready_title")} line={t("next.ready_line")}
    primary={s.username ? { label: t("next.ready_cta"), onClick: share } : { label: t("next.who"), href: "/dashboard/places" }}
    secondary={s.username ? { label: t("next.who"), href: "/dashboard/places" } : undefined} />;
}
