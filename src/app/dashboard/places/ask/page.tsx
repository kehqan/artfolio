"use client";
// Places to ask, one by one (Explore style): ✕ Not for me · ♥ Ask for a wall.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Undo2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Skeleton } from "@/components/ui";
import { useWish } from "@/components/wish/useWish";
import { AskCard } from "@/components/wish/AskCard";
import { AskSheet } from "@/components/wish/AskSheet";
import { BackToPlaces } from "@/components/wish/Back";
import { deckOf, type WishPlace } from "@/lib/wish";
import { districtOf, districtSort } from "@/lib/places";
import { useKept } from "@/lib/kept";
import { Chip, Segmented } from "@/components/ui";
import { PlacePic, Track } from "@/components/wish/Wish";
import { ChevronRight, MapPin } from "lucide-react";

export default function AskDeckPage() {
  const { t } = useT();
  const { me, list, asked, skip, undoSkip } = useWish();
  const places = list || [];
  const all = places.filter(p => p.status !== "open");
  const myDistrict = districtOf(me?.location);
  // List first (Dec 2026 tester fixes: cards alone felt like a dating app and hid places).
  const [view, setView] = useKept<"list" | "cards">("wish:view", "list");
  const [district, setDistrict] = useState<string | null>(null);
  const districts = Array.from(new Set(all.map(p => districtOf(p.district)).filter(Boolean) as string[]))
    .concat(myDistrict && !all.some(p => districtOf(p.district) === myDistrict) ? [myDistrict] : [])
    // My district first, then by number.
    .sort((a, b) => Number(b === myDistrict) - Number(a === myDistrict) || districtSort(a, b));
  const inDistrict = (p: WishPlace) => !district || districtOf(p.district) === district;
  const deck = deckOf(places, myDistrict).filter(inDistrict);
  const top = deck[0];
  const next = deck[1];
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
      <BackToPlaces />
      <h1 className="font-display text-h1 leading-none">
        {t("wish.title_deck")} {view === "cards" && all.length > 0 && <span className="tabular-nums text-fg-3">{Math.min(all.length - deck.length + 1, all.length)} / {all.length}</span>}
      </h1>
      <div className="flex flex-col gap-3">
        <Segmented label={t("wish.view")} value={view} onChange={setView} className="self-start"
          options={[{ value: "list", label: t("wish.view_list") }, { value: "cards", label: t("wish.view_cards") }]} />
        {districts.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t("places.districts")}>
            <Chip selected={!district} onClick={() => setDistrict(null)} className="am-press h-10 shrink-0">{t("wish.all_prague")}</Chip>
            {districts.map(d => (
              <Chip key={d} selected={district === d} onClick={() => setDistrict(district === d ? null : d)} className="am-press h-10 shrink-0">
                {d === myDistrict && <MapPin size={13} aria-hidden />} {d}
              </Chip>
            ))}
          </div>
        )}
      </div>
      {view === "list" && list !== undefined ? (
        <PlaceList places={[...all.filter(p => inDistrict(p) && districtOf(p.district) === myDistrict), ...all.filter(p => inDistrict(p) && districtOf(p.district) !== myDistrict)]} district={district} onUnskip={undoSkip} />
      ) : list === undefined ? <Skeleton className="h-[560px] w-full rounded-card" /> : top ? (
        <div className="relative">
          {next && <div aria-hidden className="absolute inset-x-2 top-3 bottom-0 rotate-[2.5deg] rounded-card border-hair border-line bg-surface" />}
          <div className="relative">
            <AskCard key={top.id} place={top} index={all.length - deck.length} total={all.length} big leaving={leaving}
              onSkip={onSkip} onAsk={() => setAsking(true)} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-page p-8 text-center">
          <b className="font-display text-h2">{t("wish.all_done")}</b>
          <Link href="/dashboard/places/add" className="am-press inline-flex h-11 items-center gap-1.5 rounded-control border-outline border-ink bg-mango px-4 font-ui text-body font-bold shadow-hard-1">
            <Plus size={18} aria-hidden /> {t("wish.add_place_short")}
          </Link>
          <Link href="/dashboard/places/asks" className="font-ui text-body-sm font-bold underline">{t("wish.your_asks")}</Link>
        </div>
      )}
      {lastSkip && (
        <button type="button" onClick={() => { undoSkip(lastSkip); setLastSkip(null); }} className="am-press inline-flex items-center gap-1.5 self-center font-ui text-label font-bold text-fg-2">
          <Undo2 size={15} aria-hidden /> {t("wish.skipped")} · {t("common.undo")}
        </button>
      )}
      <AskSheet place={top || null} userId={me?.id || null} open={asking} onClose={() => setAsking(false)}
        onAsked={(id, works, pics) => {
          setAsking(false);
          setLeaving("right");
          setTimeout(() => { asked(id, works, pics); setLeaving(null); }, 300);
        }} />
    </div>
  );
}

// Every place in one list: asked, skipped (bring back any of them), or new.
function PlaceList({ places, district, onUnskip }: { places: WishPlace[]; district: string | null; onUnskip: (id: string) => void }) {
  const { t, tn } = useT();
  if (!places.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-page p-6 text-center">
        <b className="font-display text-h3">{district ? t("wish.none_in", { d: district }) : t("wish.all_done")}</b>
        <Link href="/dashboard/places/add" className="am-press inline-flex h-11 items-center gap-1.5 rounded-control border-outline border-ink bg-mango px-4 font-ui text-body font-bold shadow-hard-1">
          <Plus size={18} aria-hidden /> {t("wish.add_place_short")}
        </Link>
      </div>
    );
  }
  return (
    <ul className="am-stagger flex flex-col divide-y divide-line overflow-hidden rounded-card border-hair border-line bg-surface">
      {places.map(p => (
        <li key={p.id} className="flex items-center gap-3 p-3">
          <Link href={`/dashboard/places/${p.id}`} className="am-press flex min-w-0 flex-1 items-center gap-3">
            <PlacePic place={p} className="h-14 w-14 shrink-0 rounded-control" />
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="truncate font-ui text-body font-bold text-fg">{p.name}</b>
              <span className="truncate font-ui text-label font-semibold text-fg-2">
                {[p.district, p.wall_m ? `${p.wall_m} m` : null, p.asks ? `${p.asks} ${tn("wish.asked_label", p.asks)}` : t("wish.first_ask")].filter(Boolean).join(" · ")}
              </span>
              <Track status={p.status} short className="mt-1" />
            </span>
          </Link>
          {p.asked ? <span className="shrink-0 rounded-pill bg-mango-soft px-2.5 py-1 font-ui text-caption font-bold">{t("wish.asked")}</span>
            : p.skipped ? <button type="button" onClick={() => onUnskip(p.id)} className="am-press shrink-0 rounded-pill border-hair border-line px-2.5 py-1 font-ui text-caption font-bold text-fg-2">{t("wish.bring_back")}</button>
            : <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />}
        </li>
      ))}
    </ul>
  );
}
