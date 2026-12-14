"use client";
// The Places to ask card: the place, who asked, its step, and two buttons.
// On the Places tab it is the folded widget; in the deck it is full size.
import Link from "next/link";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { WishPlace } from "@/lib/wish";
import { AskButtons, Faces, Offered, PlacePic, Tags, Track } from "./Wish";

export function AskCard({ place, index, total, onSkip, onAsk, big = false, leaving, busy, deckHref }: {
  place: WishPlace; index: number; total: number; onSkip: () => void; onAsk: () => void;
  big?: boolean; leaving?: "left" | "right" | null; busy?: boolean; deckHref?: string;
}) {
  const { t } = useT();
  const href = `/dashboard/places/${place.id}`;
  return (
    <article
      className={cn("flex flex-col gap-3 overflow-hidden rounded-card border-outline border-ink bg-surface p-4 shadow-hard-2",
        leaving === "left" ? "animate-[am-fling-left_.32s_ease-in_forwards]" : leaving === "right" ? "animate-[am-fling-right_.32s_ease-in_forwards]" : "animate-[am-rise_.3s_ease-out_backwards]")}
      aria-label={place.name}>
      <div className="relative -mx-4 -mt-4">
        <Link href={href} aria-label={place.name} className="block">
          <PlacePic place={place} className={big ? "aspect-[4/3.6]" : "aspect-[5/3]"} />
        </Link>
        <span className="pointer-events-none absolute left-3 top-3 rounded-pill bg-ink px-2.5 py-1 font-ui text-caption font-bold text-on-inverse">{t("wish.asks_open")}</span>
        {deckHref
          ? <Link href={deckHref} className="absolute right-3 top-3 rounded-pill bg-surface px-2.5 py-1 font-ui text-caption font-bold tabular-nums">{index + 1} / {total}</Link>
          : <span className="absolute right-3 top-3 rounded-pill bg-surface px-2.5 py-1 font-ui text-caption font-bold tabular-nums">{index + 1} / {total}</span>}
      </div>
      <Link href={href} className="flex items-baseline justify-between gap-3">
        <h2 className={cn("min-w-0 truncate font-display font-extrabold leading-tight", big ? "text-[28px]" : "text-[26px]")}>{place.name}</h2>
        {place.district && <span className="shrink-0 font-ui text-body-sm font-semibold text-fg-2">{place.district}</span>}
      </Link>
      {big && <Tags items={[place.wall_m ? t("wish.wall_m", { m: Number(place.wall_m) }) : null, place.hours, ...place.tags]} />}
      <Faces n={place.asks} pics={place.faces} />
      <Track status={place.status} short />
      {place.offer && <Offered offer={place.offer} />}
      <div className="pt-1"><AskButtons onSkip={onSkip} onAsk={onAsk} big={big} busy={busy || !!leaving} /></div>
    </article>
  );
}
