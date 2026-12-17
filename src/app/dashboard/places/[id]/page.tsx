"use client";
// A place to ask: its photos, its step, its own words once we talk, and the
// wish wall (every work artists asked with, yours in mango). From here an
// artist asks, changes their works, or hands the asks to an owner they know.
import { tagText } from "@/lib/tags";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Bookmark, BookmarkCheck, Check, ExternalLink, Heart, KeyRound, Link2, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { formatAgo } from "@/lib/format";
import { Button, Sheet, Skeleton, cn } from "@/components/ui";
import { OfferWorkModal } from "@/components/OfferWorkModal";
import { useWish } from "@/components/wish/useWish";
import { AskSheet } from "@/components/wish/AskSheet";
import { Faces, Offered, PlacePic, Tags, Track } from "@/components/wish/Wish";
import { BackToPlaces } from "@/components/wish/Back";
import { loadWall, pitchHref, type WallWork } from "@/lib/wish";

export default function PlacePage() {
  const { id } = useParams<{ id: string }>();
  const { t, tn, locale } = useT();
  const { me, list, asked, unask, keep } = useWish();
  const place = useMemo(() => list?.find(p => p.id === id) || null, [list, id]);
  const [wall, setWall] = useState<WallWork[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [owner, setOwner] = useState(false);
  const [offering, setOffering] = useState(false);
  const [copied, setCopied] = useState(false);

  const askedKey = place ? `${place.asked}-${place.my_works.join(",")}` : "";
  useEffect(() => {
    if (!id || !me) return;
    loadWall(createClient(), id).then(setWall);
  }, [id, me, askedKey]);

  if (list === undefined) return <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4"><BackToPlaces /><Skeleton className="h-[480px] w-full rounded-card" /></div>;
  if (!place) return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4">
      <BackToPlaces />
      <p className="font-ui text-body text-fg-2">{t("wish.gone")}</p>
    </div>
  );

  const link = typeof window !== "undefined" ? `${window.location.origin}${pitchHref(place.id)}` : pitchHref(place.id);
  async function share() {
    const text = t("wish.share_text", { n: place!.asks, name: place!.name });
    try {
      if (navigator.share) { await navigator.share({ title: place!.name, text, url: link }); return; }
    } catch { /* closed the share sheet */ }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  }

  const photos = place.photos.length ? place.photos : [""];
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4 pb-32">
      <BackToPlaces />
      <h1 className="font-display text-h1 leading-none">{place.name}</h1>

      <div className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {photos.map((_, i) => (
          <PlacePic key={i} place={place} index={i} className={cn("aspect-[4/3] shrink-0 snap-start rounded-card", photos.length > 1 ? "w-[78%]" : "w-full")} />
        ))}
      </div>

      <Tags items={[place.district, place.wall_m ? t("wish.wall_m", { m: Number(place.wall_m) }) : null, place.hours, ...place.tags.map(x => tagText(x, locale))]} />
      <Faces n={place.asks} pics={place.faces} />
      <Track status={place.status} />
      {place.offer && <Offered offer={place.offer} />}

      {place.status === "open" && (
        <div className="flex flex-col gap-3 rounded-card border-outline border-ink bg-mango p-4 shadow-hard-1">
          <b className="font-display text-h3">{t("wish.open_now")}</b>
          {place.asked && <span className="font-ui text-body-sm font-semibold">{t("wish.first_look")}</span>}
          {place.venue_id
            ? <Button variant="secondary" className="h-12 w-full text-body font-bold" onClick={() => setOffering(true)}>{t("wish.offer")}</Button>
            : <span className="font-ui text-body-sm font-semibold">{t("wish.open_soon_offer")}</span>}
        </div>
      )}

      {place.cafe_note && (
        <figure className="flex flex-col gap-2 rounded-card border-outline border-ink bg-mango-soft p-4">
          <figcaption className="flex items-center gap-2.5">
            <PlacePic place={place} className="h-9 w-9 shrink-0 rounded-full" />
            <b className="font-ui text-body-sm font-bold">{place.name}</b>
            {place.cafe_note_at && <span className="font-ui text-caption text-fg-2">{formatAgo(place.cafe_note_at, locale)}</span>}
          </figcaption>
          <blockquote className="font-display text-[22px] font-extrabold leading-tight">“{place.cafe_note}”</blockquote>
        </figure>
      )}

      {/* The wish wall: the works artists asked with, hung together. */}
      <section aria-labelledby="wishwall" className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 id="wishwall" className="font-display text-h3">{t("wish.wish_wall")}</h2>
          {wall && wall.length > 0 && <span className="font-ui text-body-sm font-semibold text-fg-2">{tn("wish.works_n", wall.length)}</span>}
        </div>
        <div className="relative overflow-hidden rounded-card bg-[#D9E2DA] p-3 pb-10">
          {wall === null ? <Skeleton className="h-40 w-full" />
            : wall.length === 0 ? (
              <button type="button" onClick={() => setAsking(true)} className="am-press grid h-40 w-full place-items-center rounded-[6px] border-[3px] border-dashed border-[#8E8574] font-ui text-body font-bold text-[#5B5444]">
                {t("wish.first_ask")}
              </button>
            ) : (
              <ul className="flex flex-wrap items-end justify-center gap-2.5">
                {wall.map((w, i) => (
                  <li key={`${w.artwork_id}-${i}`} title={[w.title, w.artist_name].filter(Boolean).join(" · ")}
                    className={cn("bg-[#3A332A] p-[3px] shadow-[0_2px_4px_rgba(0,0,0,.18)]", w.mine && "outline outline-[3px] outline-offset-2 outline-mango")}>
                    {w.artist_username
                      ? <Link href={`/${w.artist_username}`}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={w.image} alt={w.title} loading="lazy" decoding="async" className={cn("block object-cover", i % 3 === 0 ? "h-24 w-[76px]" : i % 3 === 1 ? "h-[70px] w-[88px]" : "h-20 w-16")} /></Link>
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={w.image} alt={w.title} loading="lazy" decoding="async" className={cn("block object-cover", i % 3 === 0 ? "h-24 w-[76px]" : i % 3 === 1 ? "h-[70px] w-[88px]" : "h-20 w-16")} />}
                  </li>
                ))}
              </ul>
            )}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-7 bg-[#B89F7A]" />
        </div>
        {wall && wall.some(w => w.mine) && <span className="font-ui text-label font-semibold text-fg-2">{t("wish.wall_hint")}</span>}
      </section>

      {place.found_by && (
        <div className="flex items-center gap-3 rounded-card border-hair border-line bg-surface p-3.5">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-ui text-caption font-semibold text-fg-2">{t("wish.found_by")}</span>
            {place.finder_username
              ? <Link href={`/${place.finder_username}`} className="truncate font-ui text-body font-bold hover:underline">{place.finder_name || `@${place.finder_username}`}</Link>
              : <b className="truncate font-ui text-body font-bold">{place.finder_name || "—"}</b>}
          </span>
          <span className="rounded-pill border-outline border-ink bg-mango-soft px-2.5 py-1 font-ui text-caption font-bold">{t("wish.scout")}</span>
        </div>
      )}

      {(place.on_wall_now || place.address || place.website) && (
        <div className="flex flex-col gap-2 rounded-card border-hair border-line bg-surface p-3.5 font-ui text-body-sm">
          {place.on_wall_now && <span><span className="font-semibold text-fg-2">{t("wish.on_wall_now")}: </span><b>{place.on_wall_now}</b></span>}
          {place.address && <span className="text-fg-2">{place.address}</span>}
          {place.website && <a href={place.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 self-start font-bold underline">{t("wish.website")} <ExternalLink size={13} aria-hidden /></a>}
        </div>
      )}

      {place.asked && place.status !== "open" && (
        <button type="button" onClick={() => unask(place.id)} className="self-center font-ui text-label font-semibold text-fg-3 underline">{t("wish.take_back")}</button>
      )}

      {/* Bottom actions, above the tab bar. */}
      <div className="fixed inset-x-0 bottom-[max(var(--tabbar-space,0px),var(--kb,0px))] z-dropdown border-t-hair border-line bg-page px-4 py-3 lg:left-[var(--shell-rail,0px)]">
        <div className="mx-auto flex max-w-[520px] gap-2.5">
          {!place.asked && place.status !== "open" && (
            <button type="button" onClick={() => keep(place.id, !place.kept)} aria-pressed={place.kept}
              className={cn("am-press flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-control border-outline border-ink font-ui text-[10px] font-bold leading-3",
                place.kept ? "bg-ink text-on-inverse" : "bg-surface")}>
              {place.kept ? <BookmarkCheck size={18} className="text-mango" aria-hidden /> : <Bookmark size={18} aria-hidden />}
              {place.kept ? t("wish.kept") : t("wish.keep")}
            </button>
          )}
          <Button variant="primary" className="h-12 flex-1 text-body font-bold" onClick={() => setAsking(true)}>
            {place.asked ? <><Check size={18} aria-hidden /> {place.my_works.length ? t("wish.change_works") : t("wish.asked")}</> : <><Heart size={18} fill="currentColor" aria-hidden /> {t("wish.ask")}</>}
          </Button>
          {place.status !== "open" && (
            <Button variant="secondary" className="h-12 text-body font-bold" onClick={() => setOwner(true)}><KeyRound size={17} aria-hidden /> {t("wish.know_owner")}</Button>
          )}
        </div>
      </div>

      <AskSheet place={place} userId={me?.id || null} open={asking} onClose={() => setAsking(false)}
        onAsked={(pid, works, pics) => { setAsking(false); asked(pid, works, pics); }} />

      {/* I know the owner: a card to hand over, or a link. */}
      <Sheet open={owner} onClose={() => setOwner(false)} title={t("wish.know_owner")}>
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex -rotate-1 flex-col gap-3 rounded-card border-outline border-ink bg-surface p-5 shadow-hard-2">
            <b className="font-display text-[18px] font-extrabold">{t("wish.for_name", { name: place.name })}</b>
            <b className="font-display text-[84px] font-black leading-[68px] tabular-nums">{Math.max(place.asks, 1)}</b>
            <span className="-mt-1 font-display text-[22px] font-extrabold leading-tight">{tn("wish.pitch_line", Math.max(place.asks, 1))}</span>
            {wall && wall.length > 0 && (
              <span className="flex gap-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {wall.slice(0, 5).map((w, i) => <img key={i} src={w.image} alt="" className="h-16 w-[52px] rounded-[4px] object-cover" />)}
              </span>
            )}
          </div>
          <div className="flex gap-2.5">
            <Button variant="primary" className="h-12 flex-1 text-body font-bold" onClick={share}><Link2 size={17} aria-hidden /> {copied ? t("wish.copied") : t("wish.send_link")}</Button>
            <a href={`${pitchHref(place.id)}?print=1`} target="_blank" rel="noopener" className="am-press inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-control border-outline border-ink bg-surface font-ui text-body font-bold">
              <Printer size={17} aria-hidden /> {t("wish.print")}
            </a>
          </div>
          <p className="flex items-start gap-2 font-ui text-body-sm font-semibold text-fg-2"><Check size={16} className="mt-0.5 shrink-0" aria-hidden /> {t("wish.follow_up")}</p>
        </div>
      </Sheet>

      {place.venue_id && (
        <OfferWorkModal open={offering} onClose={() => setOffering(false)} preselect={place.my_works}
          target={{ recipientId: place.venue_id, name: place.name, contextTitle: place.name }} />
      )}
    </div>
  );
}
