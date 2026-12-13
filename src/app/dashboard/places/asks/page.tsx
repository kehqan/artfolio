"use client";
// Your asks: every place you asked, with its step. Places you added wait
// for a check; places you skipped can come back.
import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { useT } from "@/lib/i18n";
import { Skeleton, cn } from "@/components/ui";
import { useWish } from "@/components/wish/useWish";
import { PlacePic, Track } from "@/components/wish/Wish";
import { BackToPlaces } from "@/components/wish/Back";

type Mine = { id: string; name: string; district: string | null; photos: string[] };

export default function AsksPage() {
  const { t } = useT();
  const { me, list, undoSkip } = useWish();
  const [waiting, setWaiting] = useKept<Mine[]>("wish:waiting", []);
  useRefresh("wish:waiting", async () => {
    if (!me) return;
    const { data } = await createClient().from("wish_places").select("id, name, district, photos").eq("found_by", me.id).eq("published", false).order("created_at", { ascending: false });
    setWaiting(((data || []) as Mine[]).map(p => ({ ...p, photos: p.photos || [] })));
  }, { ready: !!me });
  const [showSkipped, setShowSkipped] = useState(false);

  const places = list || [];
  const mine = places.filter(p => p.asked).sort((a, b) => ["open", "talking", "asks"].indexOf(a.status) - ["open", "talking", "asks"].indexOf(b.status) || b.asks - a.asks);
  const skipped = places.filter(p => p.skipped && !p.asked);

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-3 pb-16">
      <BackToPlaces />
      <h1 className="pb-1 font-display text-h1 leading-none">{t("wish.your_asks")} <span className="tabular-nums text-fg-3">{mine.length}</span></h1>
      {list === undefined && [0, 1, 2].map(i => <Skeleton key={i} className="h-[88px] w-full rounded-card" />)}
      {list !== undefined && mine.length === 0 && (
        <Link href="/dashboard/places/ask" className="am-press flex flex-col items-start gap-2 rounded-card border-outline border-ink bg-mango-soft p-5 shadow-hard-1">
          <b className="font-display text-h3">{t("wish.none_yet")}</b>
          <span className="font-ui text-body-sm font-semibold">{t("wish.start")} →</span>
        </Link>
      )}
      <ul className="flex flex-col gap-3">
        {mine.map(p => (
          <li key={p.id} className="flex flex-col">
            <Link href={`/dashboard/places/${p.id}`}
              className={cn("am-press flex items-center gap-3 rounded-card bg-surface p-3", p.status === "open" ? "border-outline border-ink shadow-hard-1" : "border-hair border-line", p.cafe_note && "rounded-b-none")}>
              <PlacePic place={p} className="h-16 w-16 shrink-0 rounded-control" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <b className="truncate font-ui text-body font-bold">{p.name}</b>
                <Track status={p.status} short />
              </span>
              {p.status === "open"
                ? <span className="rounded-control border-outline border-ink bg-mango px-3.5 py-2 font-ui text-label font-bold">{t("wish.offer_short")}</span>
                : <span className="flex flex-col items-end"><b className="font-display text-[26px] font-black leading-6 tabular-nums">{p.asks}</b><span className="font-ui text-caption font-semibold text-fg-2">{t("wish.asked_short")}</span></span>}
            </Link>
            {p.cafe_note && <span className="rounded-b-card border-x-hair border-b-hair border-line bg-mango-soft px-3.5 py-2.5 font-ui text-body-sm font-semibold">“{p.cafe_note}”</span>}
          </li>
        ))}
        {waiting.map(p => (
          <li key={p.id} className="flex items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-page p-3">
            <PlacePic place={p} className="h-16 w-16 shrink-0 rounded-control" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <b className="truncate font-ui text-body font-bold">{p.name}</b>
              <span className="font-ui text-label font-semibold text-fg-2">{t("wish.waiting")}</span>
            </span>
          </li>
        ))}
      </ul>
      <Link href="/dashboard/places/add" className="am-press flex items-center justify-center gap-2 rounded-card border-2 border-dashed border-line-strong bg-page p-4 font-ui text-body font-bold">
        <Plus size={18} aria-hidden /> {t("wish.add_place")}
      </Link>
      {skipped.length > 0 && (
        <section className="flex flex-col gap-2 pt-3">
          <button type="button" onClick={() => setShowSkipped(s => !s)} className="self-start font-ui text-label font-bold text-fg-2">
            {t("wish.skipped")} · {skipped.length} {showSkipped ? "▴" : "▾"}
          </button>
          {showSkipped && skipped.map(p => (
            <div key={p.id} className="flex items-center gap-3 rounded-card bg-sunken p-2.5">
              <PlacePic place={p} className="h-10 w-10 shrink-0 rounded-chip opacity-70" />
              <span className="min-w-0 flex-1 truncate font-ui text-body-sm font-semibold text-fg-2">{p.name}</span>
              <button type="button" onClick={() => undoSkip(p.id)} className="am-press rounded-control border-outline border-ink bg-surface px-3 py-1.5 font-ui text-label font-bold">{t("wish.bring_back")}</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
