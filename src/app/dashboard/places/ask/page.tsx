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
import { deckOf } from "@/lib/wish";

export default function AskDeckPage() {
  const { t } = useT();
  const { me, list, asked, skip, undoSkip } = useWish();
  const places = list || [];
  const all = places.filter(p => p.status !== "open");
  const deck = deckOf(places);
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
        {t("wish.title_deck")} {all.length > 0 && <span className="tabular-nums text-fg-3">{Math.min(all.length - deck.length + 1, all.length)} / {all.length}</span>}
      </h1>
      {list === undefined ? <Skeleton className="h-[560px] w-full rounded-card" /> : top ? (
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
