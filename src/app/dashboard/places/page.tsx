"use client";
// Places tab (artist), Kasra 2026-12-16, canvas "Places with two tabs".
// One switch at the top: Places to ask (the survey, a full page of its own)
// and Open for you (real offers from places that joined, places you kept,
// your asks, open calls, shows). A mango number on the switch counts what's
// open for you, so an artist on the survey still sees an offer arrive.
// Venues and curators keep their side (Looking).
import { useJourney } from "@/components/journey/JourneyProvider";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bell, ChevronRight, Plus } from "lucide-react";
import { openedPlaces, openWalls } from "@/lib/open-for-you";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { useT } from "@/lib/i18n";
import { formatDay } from "@/lib/format";
import { loadCalls, type OpenCall } from "@/lib/open-calls";
import { Alert, Skeleton, cn } from "@/components/ui";
import { WallArt } from "@/components/places/WallArt";
import { isLive, isPast, loadFeed, wantsArt, type FeedItem } from "../scene/feed";
import { useWish } from "@/components/wish/useWish";
import { AskSheet } from "@/components/wish/AskSheet";
import { PlaceBrowser } from "@/components/wish/Browser";
import { PlacePic } from "@/components/wish/Wish";
import { KeptPlaces, OpenCard } from "@/components/wish/OpenFor";
import { orderOf, type WishPlace } from "@/lib/wish";
import { districtOf } from "@/lib/places";
import LookingPage from "../looking/page";
import { SceneDetail } from "../scene/SceneDetail";
import { PostFlow } from "../scene/PostFlow";
import { OfferWorkModal, type OfferTarget } from "@/components/OfferWorkModal";
import { termsLine } from "@/components/places/WallTerms";
import { Sheet } from "@/components/ui";
import { wallDetails } from "../scene/feed";

type Tab = "ask" | "open";

const tile = "am-press flex min-w-0 flex-1 flex-col gap-2 rounded-card border-hair border-line bg-surface p-4 text-fg";
const kicker = "font-ui text-label font-bold text-fg-2";
const big = "font-display text-[60px] font-black leading-[52px] tabular-nums";

export default function PlacesPage() {
  const wish = useWish();
  if (wish.me && ["venue", "gallery", "curator"].includes(wish.me.role || "")) return <LookingPage />;
  return <ArtistPlaces wish={wish} />;
}

function ArtistPlaces({ wish }: { wish: ReturnType<typeof useWish> }) {
  const { t, tn, locale } = useT();
  const { me, list, asked, keep } = wish;
  const userId = me?.id || null;
  const [tab, setTab] = useKept<Tab>("places:tab", "ask");
  const [spot, setSpot] = useKept<string | null>("places:spot", null);
  const [startId, setStartId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const tq = q.get("tab");
    if (tq === "open" || tq === "ask") setTab(tq);
    const pq = q.get("place");
    if (pq) setTab("ask");
    setStartId(pq || spot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [feed, setFeed] = useKept<FeedItem[]>("places2:feed", []);
  const [calls, setCalls] = useKept<OpenCall[]>("places2:calls", []);
  useRefresh("places2", async () => {
    if (!userId) return;
    const sb = createClient();
    const [f, c] = await Promise.all([loadFeed(sb, userId).catch(() => null), loadCalls(sb)]);
    if (f) setFeed(f);
    if (c) setCalls(c);
  }, { ready: !!userId });

  const walls = useMemo(() => openWalls(feed, userId), [feed, userId]);
  const shows = useMemo(() => feed.filter(i => isLive(i) && !isPast(i) && i.kind === "show"), [feed]);

  const places = list || [];
  const order = useMemo(() => orderOf(places, districtOf(me?.location)), [places, me?.location]);
  const opened = openedPlaces(places);
  const keptList = places.filter(p => p.kept && !p.asked && p.status !== "open");
  const mine = places.filter(p => p.asked);
  const openCount = walls.length + opened.length;

  const [asking, setAsking] = useState<WishPlace | null>(null);
  // One Places screen (round 2 testers found two): walls, shows and posting
  // open here as sheets instead of jumping to the older Looking page.
  const [seeing, setSeeing] = useState<FeedItem | null>(null);
  const [offer, setOffer] = useState<OfferTarget | null>(null);
  const [morph, setMorph] = useState(false);
  const [posting, setPosting] = useState(false);
  const [showsOpen, setShowsOpen] = useState(false);
  function offerTo(i: FeedItem) {
    if (!i.poster) return;
    setOffer({
      recipientId: i.userId, name: i.poster.full_name || t("wish.this_place"), avatar: i.poster.avatar_url,
      contextId: i.id, contextTitle: i.title, contextLabel: i.typeLabel,
      poolRequestId: i.source === "pool" ? i.id : null, terms: i.source === "pool" ? i.raw?.details || null : null,
    });
  }
  // The app's one toast (JourneyProvider), not a look of its own.
  const { toast } = useJourney();
  const setNote = (n: { text: string; undo?: () => void } | null) => {
    if (n) toast({ title: n.text, tone: "ok", action: n.undo ? { label: t("common.undo"), onClick: n.undo } : undefined });
  };

  async function onKeep(p: WishPlace, on: boolean) {
    const ok = await keep(p.id, on);
    if (!ok) { setNote({ text: t("common.try_again") }); return; }
    setNote(on ? { text: t("wish.kept_toast"), undo: () => { keep(p.id, false); setNote(null); } } : null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3 pb-40 lg:max-w-[1040px] lg:pb-12">
      <header className="flex items-center gap-2 pt-1">
        <div role="tablist" aria-label={t("places.title")} className="flex min-w-0 flex-1 rounded-pill border-outline border-ink bg-surface p-1">
          {(["ask", "open"] as Tab[]).map(k => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn("am-press flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-pill px-2 font-ui text-body-sm font-bold transition-colors",
                tab === k ? "bg-ink text-on-inverse" : "text-fg")}>
              <span className="truncate">{k === "ask" ? t("places.tab_ask") : t("places.tab_open")}</span>
              {k === "open" && openCount > 0 && (
                <span className="grid h-5 min-w-5 place-items-center rounded-pill border-outline border-ink bg-mango px-1.5 font-ui text-caption font-extrabold tabular-nums text-fg">{openCount}</span>
              )}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setPosting(true)} aria-label={t("places.post")} title={t("places.post")}
          className="am-press grid h-12 w-12 shrink-0 place-items-center rounded-full border-outline border-ink bg-surface shadow-hard-1">
          <Plus size={20} aria-hidden />
        </button>
      </header>

      {list === null && <Alert tone="info">{t("wish.not_ready")}</Alert>}

      {tab === "ask" ? (
        list === undefined || startId === undefined ? <Skeleton className="h-[560px] w-full rounded-card" />
          : order.length ? (
            <PlaceBrowser places={order} startId={startId} onAsk={setAsking} onKeep={onKeep} onSpot={setSpot} />
          ) : list ? (
            <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-page p-6 text-center">
              <b className="font-display text-h3">{t("wish.all_done")}</b>
              <Link href="/dashboard/places/add" className="am-press inline-flex h-11 items-center gap-1.5 rounded-control border-outline border-ink bg-mango px-4 font-ui text-body font-bold shadow-hard-1">
                <Plus size={18} aria-hidden /> {t("wish.add_place_short")}
              </Link>
            </div>
          ) : null
      ) : (
        <div className="flex flex-col gap-4 pt-1">
          {/* Open walls: places on Artomango looking now, and asked or kept places that opened. */}
          {openCount > 0 ? (
            <section className="flex flex-col gap-2.5" aria-labelledby="openwalls">
              <div className="flex items-baseline justify-between">
                <h2 id="openwalls" className="font-display text-h3">{t("wish.open_walls")}</h2>
                <span className="font-ui text-label font-bold tabular-nums text-fg-2">{openCount}</span>
              </div>
              <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:px-0">
                {opened.map(p => (
                  <OpenCard key={p.id} href={`/dashboard/places/${p.id}`} name={p.name} facts={[p.district, p.wall_m ? t("wish.wall_m", { m: Number(p.wall_m) }) : null].filter(Boolean).join(" · ")}
                    terms={termsLine(null, t, locale)}
                    pic={<PlacePic place={p} className="h-full w-full" />} sole={openCount === 1} />
                ))}
                {walls.map(w => (
                  <OpenCard key={w.key} onOpen={() => setSeeing(w)} name={w.poster?.full_name || w.title}
                    facts={[w.where, w.deadline ? formatDay(w.deadline, locale) : null].filter(Boolean).join(" · ")}
                    terms={termsLine(wallDetails(w), t, locale)}
                    pic={w.images[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={w.images[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                      : <WallArt seed={w.key} />} sole={openCount === 1} />
                ))}
              </div>
            </section>
          ) : (
            <div className="flex flex-col gap-1 rounded-card border-2 border-dashed border-line-strong p-4">
              <b className="flex items-center gap-2 font-display text-[22px] font-extrabold leading-tight"><Bell size={20} aria-hidden /> {t("wish.no_open_title")}</b>
              <span className="font-ui text-body-sm font-semibold text-fg-2">{t("wish.no_open_body")}</span>
            </div>
          )}

          {/* Kept for later. */}
          {keptList.length > 0 && <KeptPlaces places={keptList} onOpen={id => { setStartId(id); setTab("ask"); }} />}

          <div className="flex gap-3">
            <Link href="/dashboard/places/asks" className={tile}>
              <span className={kicker}>{t("wish.your_asks")}</span>
              <b className={big}>{mine.length}</b>
              {mine.length > 0
                ? <span aria-hidden className="flex">{mine.slice(0, 3).map((p, i) => <PlacePic key={p.id} place={p} className={cn("h-9 w-9 rounded-chip ring-2 ring-surface", i > 0 && "-ml-2.5")} />)}</span>
                : <span className="font-ui text-label font-semibold text-fg-2">{t("wish.none_yet")}</span>}
            </Link>
            <Link href="/dashboard/calls" className={tile}>
              <span className={kicker}>{t("places.calls")}</span>
              <b className={big}>{calls.length}</b>
              <span className="truncate font-ui text-label font-semibold">{calls[0] ? t("wish.next_on", { date: formatDay(calls[0].deadline, locale) }) : t("wish.none")}</span>
            </Link>
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={() => setShowsOpen(true)} className={cn(tile, "text-left")}>
              <span className={kicker}>{t("places.shows")}</span>
              <b className={big}>{shows.length}</b>
              <span className="truncate font-ui text-label font-semibold">{shows[0]?.title || t("wish.none")}</span>
            </button>
            <Link href="/dashboard/places/add" className={cn(tile, "items-start border-2 border-dashed border-line-strong bg-page")}>
              <span className="grid h-10 w-10 place-items-center rounded-full border-outline border-ink bg-mango"><Plus size={20} strokeWidth={2.4} aria-hidden /></span>
              <b className="font-display text-[22px] font-extrabold leading-tight">{t("wish.know_place")}</b>
              <span className="font-ui text-label font-semibold text-fg-2">{t("wish.add_it")}</span>
            </Link>
          </div>
        </div>
      )}

      <Sheet open={showsOpen} onClose={() => setShowsOpen(false)} title={t("places.shows")}>
        {shows.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {shows.map(i => (
              <li key={i.key}>
                <button type="button" onClick={() => { setShowsOpen(false); setSeeing(i); }} className="am-press flex w-full items-center gap-3 py-3 text-left">
                  <span className="h-14 w-14 shrink-0 overflow-hidden bg-sunken">
                    {i.images[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={i.images[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                      : <WallArt seed={i.key} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate font-ui text-body font-semibold">{i.title}</b>
                    <span className="truncate font-ui text-caption text-fg-2">{[i.where, i.start ? formatDay(i.start, locale) : null].filter(Boolean).join(" · ")}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="py-4 font-ui text-body-sm text-fg-2">{t("wish.no_shows")}</p>}
      </Sheet>

      <SceneDetail item={seeing} mine={!!seeing && seeing.userId === userId} onClose={() => setSeeing(null)}
        onMessage={i => { setMorph(true); offerTo(i); }}
        actionLabel={seeing?.kind === "show" ? undefined : t("looking.offer_work")}
        onEdit={() => {}} onDelete={async () => {}} />

      <OfferWorkModal open={!!offer} target={offer} morph={morph} onClose={() => { setMorph(false); setOffer(null); }} preselect={[]} />

      <PostFlow open={posting} start="place" onClose={() => setPosting(false)}
        onPosted={() => userId && loadFeed(createClient(), userId).then(setFeed).catch(() => {})} />

      <AskSheet place={asking} userId={userId} open={!!asking} onClose={() => setAsking(null)}
        onAsked={(id, works, pics) => {
          const p = places.find(x => x.id === id);
          setAsking(null);
          asked(id, works, pics);
          const k = (p?.asked ? p.asks : (p?.asks || 0) + 1);
          setNote({ text: works.length ? tn("wish.asked_toast", works.length, { k }) : t("wish.asked_toast_none", { k }) });
        }} />
    </div>
  );
}
