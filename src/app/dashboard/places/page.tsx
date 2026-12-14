"use client";
// Places tab (artist), Kasra 2026-12-13, canvas "Places to ask".
// At launch there are few cafés, so the page leads with Places to ask:
// artists ask the places they love for a wall, with the works they'd hang.
// Then the mini widgets: Your asks, Open calls, Shows, and Walls open now
// when real places post. Venues and curators keep their side (Looking).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, Undo2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { useT } from "@/lib/i18n";
import { formatDay } from "@/lib/format";
import { loadCalls, type OpenCall } from "@/lib/open-calls";
import { Alert, Skeleton, cn } from "@/components/ui";
import { isLive, isPast, loadFeed, wantsArt, type FeedItem } from "../scene/feed";
import { useWish } from "@/components/wish/useWish";
import { AskCard } from "@/components/wish/AskCard";
import { AskSheet } from "@/components/wish/AskSheet";
import { PlacePic } from "@/components/wish/Wish";
import { deckOf } from "@/lib/wish";
import { districtOf } from "@/lib/places";
import LookingPage from "../looking/page";

const tile = "am-press flex min-w-0 flex-1 flex-col gap-2 rounded-card border-hair border-line bg-surface p-4 text-fg";
const kicker = "font-ui text-label font-bold text-fg-2";
const big = "font-display text-[60px] font-black leading-[52px] tabular-nums";

export default function PlacesPage() {
  const { me, list, asked, skip, undoSkip } = useWish();
  if (me && ["venue", "gallery", "curator"].includes(me.role || "")) return <LookingPage />;
  return <ArtistPlaces list={list} userId={me?.id || null} district={districtOf(me?.location)} asked={asked} skip={skip} undoSkip={undoSkip} />;
}

function ArtistPlaces({ list, userId, district, asked, skip, undoSkip }: {
  list: ReturnType<typeof useWish>["list"]; userId: string | null; district: string | null;
  asked: ReturnType<typeof useWish>["asked"]; skip: (id: string) => Promise<void>; undoSkip: (id: string) => Promise<void>;
}) {
  const { t, locale } = useT();
  const [feed, setFeed] = useKept<FeedItem[]>("places2:feed", []);
  const [calls, setCalls] = useKept<OpenCall[]>("places2:calls", []);
  useRefresh("places2", async () => {
    if (!userId) return;
    const sb = createClient();
    const [f, c] = await Promise.all([loadFeed(sb, userId).catch(() => null), loadCalls(sb)]);
    if (f) setFeed(f);
    if (c) setCalls(c);
  }, { ready: !!userId });

  const walls = useMemo(() => feed.filter(i => i.userId !== userId && isLive(i) && !isPast(i) && wantsArt(i) && i.source === "pool"), [feed, userId]);
  const shows = useMemo(() => feed.filter(i => isLive(i) && !isPast(i) && i.kind === "show"), [feed]);

  const places = list || [];
  const all = places.filter(p => p.status !== "open");
  const deck = deckOf(places, district);
  const top = deck[0];
  const mine = places.filter(p => p.asked);
  const opened = places.filter(p => p.status === "open" && p.asked);

  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  const [lastSkip, setLastSkip] = useState<string | null>(null);
  useEffect(() => { if (!lastSkip) return; const id = setTimeout(() => setLastSkip(null), 6000); return () => clearTimeout(id); }, [lastSkip]);

  function onSkip() {
    if (!top || leaving) return;
    setLeaving("left");
    const id = top.id;
    setTimeout(() => { skip(id); setLeaving(null); setLastSkip(id); }, 300);
  }

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4 pb-16">
      <header className="flex items-end justify-between gap-3 pt-2">
        <h1 className="font-display text-display leading-none text-fg">{t("places.title")}</h1>
        <Link href="/dashboard/looking?post=1" className="am-press inline-flex h-10 items-center gap-1.5 rounded-control border-outline border-ink bg-surface px-3.5 font-ui text-label font-bold shadow-hard-1">
          <Plus size={16} aria-hidden /> {t("places.post")}
        </Link>
      </header>

      {list === null && <Alert tone="info">{t("wish.not_ready")}</Alert>}

      {/* A place you asked opened its wall: first look. */}
      {opened.map(p => (
        <Link key={p.id} href={`/dashboard/places/${p.id}`} className="am-press flex items-center gap-3 rounded-card border-outline border-ink bg-mango p-3 shadow-hard-1">
          <PlacePic place={p} className="h-14 w-14 shrink-0 rounded-control" />
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate font-ui text-body font-bold">{t("wish.opened", { name: p.name })}</b>
            <span className="font-ui text-label font-semibold">{t("wish.first_look")}</span>
          </span>
          <ArrowRight size={20} aria-hidden />
        </Link>
      ))}

      {/* Walls open now: real places that posted. */}
      {walls.length > 0 && (
        <Link href="/dashboard/looking?kind=walls" className="am-press flex items-center gap-3 rounded-card border-outline border-ink bg-surface p-3 shadow-hard-1">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-control bg-mango font-display text-[30px] font-black tabular-nums">{walls.length}</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="font-ui text-body font-bold">{t("wish.walls_open")}</b>
            <span className="truncate font-ui text-label font-semibold text-fg-2">{walls.slice(0, 2).map(w => w.poster?.full_name || w.title).join(" · ")}</span>
          </span>
          <ArrowRight size={20} aria-hidden />
        </Link>
      )}

      {/* Places to ask: one card, two buttons. */}
      {list === undefined ? (
        <Skeleton className="h-[460px] w-full rounded-card" />
      ) : top ? (
        <AskCard key={top.id} place={top} index={all.length - deck.length} total={all.length} leaving={leaving}
          onSkip={onSkip} onAsk={() => setAsking(true)} deckHref="/dashboard/places/ask" />
      ) : list && all.length > 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-page p-6 text-center">
          <b className="font-display text-h3">{t("wish.all_done")}</b>
          <Link href="/dashboard/places/add" className="am-press inline-flex h-11 items-center gap-1.5 rounded-control border-outline border-ink bg-mango px-4 font-ui text-body font-bold shadow-hard-1">
            <Plus size={18} aria-hidden /> {t("wish.add_place_short")}
          </Link>
        </div>
      ) : null}
      {lastSkip && (
        <button type="button" onClick={() => { undoSkip(lastSkip); setLastSkip(null); }} className="am-press inline-flex items-center gap-1.5 self-center font-ui text-label font-bold text-fg-2">
          <Undo2 size={15} aria-hidden /> {t("wish.skipped")} · {t("common.undo")}
        </button>
      )}

      {/* Mini widgets, two by two. */}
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
        <Link href="/dashboard/looking?kind=shows" className={tile}>
          <span className={kicker}>{t("places.shows")}</span>
          <b className={big}>{shows.length}</b>
          <span className="truncate font-ui text-label font-semibold">{shows[0]?.title || t("wish.none")}</span>
        </Link>
        <Link href="/dashboard/places/add" className={cn(tile, "items-start border-2 border-dashed border-line-strong bg-page")}>
          <span className="grid h-10 w-10 place-items-center rounded-full border-outline border-ink bg-mango"><Plus size={20} strokeWidth={2.4} aria-hidden /></span>
          <b className="font-display text-[22px] font-extrabold leading-tight">{t("wish.know_place")}</b>
          <span className="font-ui text-label font-semibold text-fg-2">{t("wish.add_it")}</span>
        </Link>
      </div>

      <AskSheet place={top || null} userId={userId} open={asking} onClose={() => setAsking(false)}
        onAsked={(id, works, pics) => {
          setAsking(false);
          setLeaving("right");
          setTimeout(() => { asked(id, works, pics); setLeaving(null); }, 300);
        }} />
    </div>
  );
}
