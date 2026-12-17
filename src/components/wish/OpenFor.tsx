"use client";
// Open for you (Places, second tab): the widgets for what is open to you.
// Shown in Admin › Widgets too.
import type React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/components/ui";
import type { WishPlace } from "@/lib/wish";
import { PlacePic } from "./Wish";

/** One open wall: their wall, Open now, one line of facts, Offer your works. */
export function OpenCard({ href, onOpen, name, facts, terms, pic, sole }: { href?: string; onOpen?: () => void; name: string; facts: string; terms?: string; pic: React.ReactNode; sole: boolean }) {
  const { t } = useT();
  const cls = cn("am-press flex shrink-0 snap-start flex-col gap-2.5 text-left", sole ? "w-full" : "w-[82%] max-w-[340px]");
  const inner = (
    <>
      <span className="relative block aspect-[3/2] overflow-hidden rounded-card border-hair border-line">
        {pic}
        <span className="absolute left-2.5 top-2.5 rounded-pill border-outline border-ink bg-mango px-2.5 py-1 font-ui text-caption font-bold">{t("wish.open_now_chip")}</span>
      </span>
      <b className="truncate font-display text-[24px] font-extrabold leading-tight">{name}</b>
      {facts && <span className="-mt-1.5 truncate font-ui text-body-sm font-semibold text-fg-2">{facts}</span>}
      {/* The deal in one line, before anyone taps Offer (round 2 testers: "terms hidden"). */}
      {terms && <span className="-mt-1 font-ui text-body-sm text-fg">{terms}</span>}
      <span className="flex h-12 items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-body font-bold shadow-hard-1">
        {t("wish.offer")} <ArrowRight size={17} aria-hidden />
      </span>
    </>
  );
  return onOpen
    ? <button type="button" onClick={onOpen} className={cls}>{inner}</button>
    : <Link href={href || "#"} className={cls}>{inner}</Link>;
}

/** Places kept for later: their photos and the count. Tap one to see it again. */
export function KeptPlaces({ places, onOpen }: { places: Pick<WishPlace, "id" | "name" | "photos">[]; onOpen?: (id: string) => void }) {
  const { t } = useT();
  return (
    <section className="flex flex-col gap-3 rounded-card border-hair border-line bg-surface p-4" aria-labelledby="kept">
      <div className="flex items-baseline justify-between">
        <h2 id="kept" className="font-ui text-label font-bold text-fg-2">★ {t("wish.kept_places")}</h2>
        <b className="font-display text-[28px] font-black leading-none tabular-nums">{places.length}</b>
      </div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
        {places.map(p => (
          <Link key={p.id} href={`/dashboard/places?place=${p.id}`} onClick={() => onOpen?.(p.id)}
            className="am-press relative block h-[116px] w-24 shrink-0 overflow-hidden rounded-control">
            <PlacePic place={p} className="h-full w-full" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-black/60 px-1.5 pb-1 pt-4 font-ui text-caption font-bold text-white"><span className="line-clamp-2">{p.name}</span></span>
          </Link>
        ))}
      </div>
      <span className="font-ui text-body-sm font-semibold text-fg-2">{t("wish.kept_hint")}</span>
    </section>
  );
}
