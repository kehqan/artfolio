"use client";
// Places to ask: the small pieces every screen shares (canvas "Places to ask",
// Kasra 2026-12-13). Art first, numbers, almost no sentences.
import Link from "next/link";
import { ArrowRight, Check, Heart, X } from "lucide-react";
import { dealLink } from "@/lib/deals";
import { cn } from "@/components/ui";
import { WallArt } from "@/components/places/WallArt";
import { useT } from "@/lib/i18n";
import { STATUSES, type MyOffer, type WishPlace, type WishStatus } from "@/lib/wish";

/** The place's first photo, or a drawn wall so the card never looks empty. */
export function PlacePic({ place, className, index = 0 }: { place: Pick<WishPlace, "id" | "photos" | "name">; className?: string; index?: number }) {
  const src = place.photos[index];
  return (
    <span className={cn("relative block overflow-hidden bg-sunken", className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt={place.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        : <WallArt seed={place.id} />}
    </span>
  );
}

/** Who asked: up to three small works and the count. */
/** "You already offered 2 works": an open deal with this café, one tap away. */
export function Offered({ offer, className }: { offer: MyOffer; className?: string }) {
  const { tn } = useT();
  return (
    <Link href={dealLink(offer.deal)}
      className={cn("am-press flex min-h-11 items-center gap-2 rounded-card border-outline border-ink bg-mango-soft px-3 py-2 font-ui text-body-sm font-bold", className)}>
      <Check size={16} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">{tn(offer.mine ? "wish.offered" : "wish.they_asked", Math.max(1, offer.n))}</span>
      <ArrowRight size={16} aria-hidden className="shrink-0" />
    </Link>
  );
}

export function Faces({ n, pics, className }: { n: number; pics: string[]; className?: string }) {
  const { tn, t } = useT();
  if (!n) return <span className={cn("font-ui text-body-sm font-semibold text-fg-2", className)}>{t("wish.first_ask")}</span>;
  return (
    <span className={cn("flex items-center gap-2", className)}>
      {pics.length > 0 && (
        <span aria-hidden className="flex">
          {pics.slice(0, 3).map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={p} alt="" loading="lazy" decoding="async" className={cn("h-7 w-7 rounded-full object-cover ring-2 ring-surface", i > 0 && "-ml-2")} />
          ))}
        </span>
      )}
      <b className="font-display text-[22px] font-extrabold leading-none tabular-nums">{n}</b>
      <span className="font-ui text-label font-semibold text-fg-2">{tn("wish.asked_label", n)}</span>
    </span>
  );
}

/** Three steps: Artists ask → We talk → Wall opens. */
export function Track({ status, short = false, className }: { status: WishStatus; short?: boolean; className?: string }) {
  const { t } = useT();
  const at = STATUSES.indexOf(status);
  if (short) {
    return (
      <span className={cn("flex items-center gap-1", className)}>
        {STATUSES.map((s, i) => <span key={s} aria-hidden className={cn("h-1.5 w-6 rounded-pill", i < at ? "bg-ink" : i === at ? "bg-mango" : "bg-line")} />)}
        <span className="ml-1.5 font-ui text-caption font-bold">{t(`wish.short_${status}` as "wish.short_asks")}</span>
      </span>
    );
  }
  return (
    <ol className={cn("flex gap-1.5", className)} aria-label={t(`wish.short_${status}` as "wish.short_asks")}>
      {STATUSES.map((s, i) => (
        <li key={s} className="flex flex-1 flex-col gap-1.5" aria-current={i === at ? "step" : undefined}>
          <span aria-hidden className={cn("h-1.5 rounded-pill", i < at ? "bg-ink" : i === at ? "bg-mango" : "bg-line")} />
          <span className={cn("font-ui text-caption", i === at ? "font-bold text-fg" : i < at ? "font-semibold text-fg" : "font-semibold text-fg-3")}>{t(`wish.stage_${s}` as "wish.stage_asks")}</span>
        </li>
      ))}
    </ol>
  );
}

/** ✕ Not for me · ♥ Ask for a wall. */
export function AskButtons({ onSkip, onAsk, asked, big = false, busy = false }: { onSkip?: () => void; onAsk: () => void; asked?: boolean; big?: boolean; busy?: boolean }) {
  const { t } = useT();
  const size = big ? "h-[68px] w-[68px]" : "h-16 w-16";
  return (
    <div className="flex items-start justify-center gap-12">
      {onSkip && (
        <button type="button" onClick={onSkip} disabled={busy} className="am-press flex flex-col items-center gap-1.5">
          <span className={cn(size, "grid place-items-center rounded-full border-outline border-ink bg-surface")}><X size={28} strokeWidth={2.6} aria-hidden /></span>
          <span className="font-ui text-caption font-semibold text-fg-2">{t("wish.not_for_me")}</span>
        </button>
      )}
      <button type="button" onClick={onAsk} disabled={busy} aria-pressed={asked} className="am-press flex flex-col items-center gap-1.5">
        <span className={cn(size, "grid place-items-center rounded-full border-outline border-ink bg-mango shadow-hard-1")}><Heart size={28} fill="currentColor" aria-hidden /></span>
        <span className="font-ui text-caption font-semibold text-fg-2">{asked ? t("wish.asked") : t("wish.ask")}</span>
      </button>
    </div>
  );
}

/** Small tags: district, wall, hours... */
export function Tags({ items }: { items: (string | null | undefined)[] }) {
  const list = items.filter(Boolean) as string[];
  if (!list.length) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {list.map(x => <span key={x} className="rounded-pill bg-sunken px-2.5 py-1 font-ui text-label font-semibold">{x}</span>)}
    </span>
  );
}

export const placeTags = (p: WishPlace, wallLabel: (m: number) => string) =>
  [p.district, p.wall_m ? wallLabel(Number(p.wall_m)) : null, p.hours, ...p.tags];
