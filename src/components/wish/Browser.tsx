"use client";
// Places to ask, full page (Kasra 2026-12-16, canvas "Places to ask, full page").
// Sideways = another place: a ribbon of place names slides with you, and the
// photos swipe left and right. Up = more of this place: the rest of its
// photos, then the wall, what hangs there now, the works artists asked with
// and where it stands. Ask for a wall and Keep stay pinned above the tab bar.
// No "Not for me": artists may change their mind.
import { tagText } from "@/lib/tags";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, ExternalLink, Heart, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { cn } from "@/components/ui";
import { loadWall, markSeen, type WallWork, type WishPlace } from "@/lib/wish";
import { Faces, Offered, PlacePic, Tags, Track } from "./Wish";

export function PlaceBrowser({ places, startId, onAsk, onKeep, onSpot }: {
  places: WishPlace[];
  /** Open on this place (from ?place= or the last one looked at). */
  startId?: string | null;
  onAsk: (p: WishPlace) => void;
  onKeep: (p: WishPlace, on: boolean) => void;
  /** The place in view changed (kept, so coming back lands on it). */
  onSpot?: (id: string) => void;
}) {
  const { t } = useT();
  const n = places.length;
  const pager = useRef<HTMLDivElement>(null);
  const ribbon = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const panes = useRef<(HTMLDivElement | null)[]>([]);
  const start = Math.max(0, places.findIndex(p => p.id === startId));
  const [at, setAt] = useState(start);
  const [height, setHeight] = useState<number | null>(null);
  const atRef = useRef(at);
  atRef.current = at;

  // Land on the starting place without an animation.
  useLayoutEffect(() => {
    const el = pager.current;
    if (el && start) el.scrollLeft = start * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Which place is in view: the pane nearest the middle.
  const onScroll = useCallback(() => {
    const el = pager.current;
    if (!el) return;
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (i !== atRef.current) setAt(Math.min(i, n));
  }, [n]);

  const go = useCallback((i: number) => {
    const el = pager.current;
    if (!el) return;
    const j = Math.max(0, Math.min(i, n));
    el.scrollTo({ left: j * el.clientWidth, behavior: "smooth" });
  }, [n]);

  // The pager is as tall as the place in view (each place has its own length).
  useEffect(() => {
    const pane = panes.current[at];
    if (!pane) return;
    const fit = () => setHeight(pane.offsetHeight);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(pane);
    return () => ro.disconnect();
  }, [at, n]);

  // A new place starts at its top photo, and its name slides to the middle of the ribbon.
  const first = useRef(true);
  useEffect(() => {
    const r = ribbon.current?.querySelector<HTMLElement>(`[data-i="${at}"]`);
    const rb = ribbon.current;
    if (r && rb) rb.scrollTo({ left: r.offsetLeft - rb.clientWidth / 2 + r.offsetWidth / 2, behavior: first.current ? "auto" : "smooth" });
    if (!first.current) {
      const y = top.current ? top.current.getBoundingClientRect().top + window.scrollY : 0;
      if (window.scrollY > y + 4) window.scrollTo({ top: y, behavior: "smooth" });
    }
    first.current = false;
    if (places[at]) onSpot?.(places[at].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  // Admins see how many artists saw each place (once per artist).
  const seen = useRef(new Set<string>());
  useEffect(() => {
    const p = places[at];
    if (!p || seen.current.has(p.id)) return;
    const id = setTimeout(() => { seen.current.add(p.id); markSeen(createClient(), [p.id]).catch(() => {}); }, 1200);
    return () => clearTimeout(id);
  }, [at, places]);

  const place = places[at] || null;
  const asked = places.filter(p => p.asked).length;
  const firstNotAsked = places.findIndex(p => !p.asked);
  const next = places[at + 1] || null;

  return (
    <div ref={top} className="flex flex-col">
      {/* Where you are: the places, by name. Stays at the top while you scroll a place. */}
      <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-page/95 pl-4 pr-3 backdrop-blur lg:order-[-2]">
        <div ref={ribbon} className="relative flex min-w-0 flex-1 items-end gap-5 overflow-x-auto py-2 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label={t("places.tab_ask")}>
          {places.map((p, i) => (
            <button key={p.id} type="button" role="tab" aria-selected={i === at} data-i={i} onClick={() => go(i)}
              className={cn("shrink-0 whitespace-nowrap border-b-[3px] pb-1 transition-colors",
                i === at ? "border-mango font-display text-[19px] font-extrabold leading-6 text-fg" : "border-transparent font-ui text-body font-semibold leading-6 text-fg-3")}>
              {p.name}{p.kept && !p.asked && <span aria-hidden> ★</span>}
            </button>
          ))}
          <button type="button" role="tab" aria-selected={at === n} data-i={n} onClick={() => go(n)}
            className={cn("shrink-0 border-b-[3px] pb-1 font-ui text-body font-semibold leading-6", at === n ? "border-mango text-fg" : "border-transparent text-fg-3")}>
            <Plus size={16} className="inline" aria-hidden /><span className="sr-only">{t("wish.add_love")}</span>
          </button>
        </div>
        <span className="shrink-0 font-ui text-label font-bold tabular-nums text-fg-2">{Math.min(at + 1, n)} / {n}</span>
        <span className="hidden shrink-0 gap-1.5 sm:flex">
          <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label={t("wish.prev")} className="am-press grid h-9 w-9 place-items-center rounded-full border-outline border-ink bg-surface disabled:border-line disabled:text-fg-3"><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" onClick={() => go(at + 1)} disabled={at >= n} aria-label={t("wish.next")} className="am-press grid h-9 w-9 place-items-center rounded-full border-outline border-ink bg-surface disabled:border-line disabled:text-fg-3"><ChevronRight size={18} aria-hidden /></button>
        </span>
      </div>

      <div ref={pager} onScroll={onScroll} style={height ? { height } : undefined}
        className="-mx-4 flex snap-x snap-mandatory items-start overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0">
        {places.map((p, i) => (
          <div key={p.id} ref={el => { panes.current[i] = el; }} className="w-full shrink-0 snap-center snap-always" aria-hidden={i !== at}>
            <PlacePane place={p} active={Math.abs(i - at) <= 1} />
          </div>
        ))}
        <div ref={el => { panes.current[n] = el; }} className="w-full shrink-0 snap-center snap-always px-4 sm:px-0" aria-hidden={at !== n}>
          <EndPane n={n} asked={asked} onNotYet={firstNotAsked >= 0 ? () => go(firstNotAsked) : undefined} />
        </div>
      </div>

      {place && <ActionBar place={place} next={next} onAsk={() => onAsk(place)} onKeep={on => onKeep(place, on)} onNext={() => go(at + 1)} />}
    </div>
  );
}

/** One place: the big photo first, then (scrolling up) the rest of it. */
function PlacePane({ place, active }: { place: WishPlace; active: boolean }) {
  const { t, tn, locale } = useT();
  const more = useRef<HTMLDivElement>(null);
  const [wall, setWall] = useState<WallWork[] | null>(null);
  const askedKey = `${place.asked}-${place.my_works.join(",")}`;
  useEffect(() => {
    if (!active) return;
    let live = true;
    loadWall(createClient(), place.id).then(w => { if (live) setWall(w); }).catch(() => {});
    return () => { live = false; };
  }, [active, place.id, askedKey]);

  const photos = place.photos.length;
  const rest = Array.from({ length: Math.max(0, photos - 1) }, (_, i) => i + 1);
  // The wall size is shown once, next to the faces; not again in the tags.
  const tags = useMemo(() => [place.hours, ...place.tags.map(x => tagText(x, locale))], [place, t, locale]);
  const down = () => more.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <article className="flex flex-col gap-4 pb-6 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start lg:gap-x-8" aria-label={place.name}>
      {/* Laptop: photos on the left, what to know on the right (round 2 testers). */}
      <div className="relative lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <PlacePic place={place} className="h-[min(440px,50svh)] w-full sm:rounded-card" />
        <span className="absolute left-4 top-3.5 flex gap-1.5">
          <span className="rounded-pill bg-ink px-2.5 py-1 font-ui text-caption font-bold text-on-inverse">{t(`wish.short_${place.status}` as "wish.short_asks")}</span>
          {place.kept && !place.asked && <span className="rounded-pill border-outline border-ink bg-mango px-2.5 py-1 font-ui text-caption font-bold">★ {t("wish.kept_by_you")}</span>}
          {place.asked && <span className="rounded-pill border-outline border-ink bg-mango px-2.5 py-1 font-ui text-caption font-bold">✓ {t("wish.asked")}</span>}
        </span>
        {/* Up for more of this place: a bar per photo, like stories turned on their side. */}
        {photos > 1 && (
          <span aria-hidden className="absolute bottom-16 right-3 top-3.5 flex w-[5px] flex-col gap-[5px]">
            {Array.from({ length: Math.min(photos, 8) }, (_, i) => <span key={i} className={cn("flex-1 rounded-pill", i === 0 ? "bg-ink" : "bg-ink/20")} />)}
          </span>
        )}
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-black/55 sm:rounded-b-card" />
        <span className="pointer-events-none absolute bottom-3.5 left-4 right-24 flex flex-col text-white">
          <h2 className="truncate font-display text-[34px] font-extrabold leading-9">{place.name}</h2>
          {place.district && <span className="font-ui text-body-sm font-semibold">{place.district}</span>}
        </span>
        <button type="button" onClick={down}
          className="am-press absolute bottom-3.5 right-3 flex items-center gap-1 rounded-pill bg-ink/80 px-2.5 py-1.5 font-ui text-caption font-bold text-white">
          <ArrowDown size={13} aria-hidden /> {rest.length ? tn("wish.more_photos", rest.length) : t("wish.details")}
        </button>
      </div>

      <div className="flex flex-col gap-3 px-4 sm:px-0 lg:col-start-2 lg:row-start-1">
        <div className="flex items-center justify-between gap-3">
          <Faces n={place.asks} pics={place.faces} />
          {place.wall_m && <b className="shrink-0 font-ui text-label font-bold">{t("wish.wall_m", { m: Number(place.wall_m) })}</b>}
        </div>
        {place.cafe_note && (
          <blockquote className="font-ui text-body font-semibold leading-snug">
            “{place.cafe_note}”
            <span className="mt-1 block font-ui text-caption font-semibold text-fg-2">{place.name}</span>
          </blockquote>
        )}
        {place.offer && <Offered offer={place.offer} />}
      </div>

      {/* Up: the rest of the photos, then the details. */}
      <div ref={more} className="flex scroll-mt-14 flex-col gap-1 lg:col-start-1 lg:row-start-3">
        {rest.map(i => <PlacePic key={i} place={place} index={i} className="aspect-[4/3] w-full sm:rounded-card" />)}
      </div>

      <div className="flex flex-col gap-5 px-4 sm:px-0 lg:col-start-2 lg:row-span-2 lg:row-start-2">
        {tags.some(Boolean) && <Section title={t("wish.details")}><Tags items={tags} /></Section>}
        {place.on_wall_now && <Section title={t("wish.on_wall_now")}><span className="font-ui text-body font-semibold">{place.on_wall_now}</span></Section>}
        <Section title={wall && wall.length ? `${t("wish.works_asked")} · ${wall.length}` : t("wish.works_asked")}>
          <MiniWall wall={wall} />
        </Section>
        <Section title={t("wish.where_it_is")}><Track status={place.status} /></Section>
        {place.found_by && (
          <span className="font-ui text-body-sm font-semibold text-fg-2">{t("wish.found_by")} <b className="text-fg">{place.finder_name || (place.finder_username ? `@${place.finder_username}` : "—")}</b></span>
        )}
        <Link href={`/dashboard/places/${place.id}`} className="am-press flex items-center justify-between gap-3 rounded-card border-hair border-line bg-surface p-3.5 font-ui text-body-sm font-bold">
          <span className="flex flex-col">
            {t("wish.place_page")}
            <span className="font-semibold text-fg-2">{[place.address, t("wish.know_owner")].filter(Boolean).join(" · ")}</span>
          </span>
          <ExternalLink size={16} aria-hidden className="shrink-0" />
        </Link>
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-ui text-caption font-bold uppercase tracking-[.04em] text-fg-2">{title}</h3>
      {children}
    </section>
  );
}

/** The works artists asked with, hung on a little wall (yours framed in mango). */
function MiniWall({ wall }: { wall: WallWork[] | null }) {
  const { t } = useT();
  if (wall === null) return <span className="block h-24 animate-pulse rounded-card bg-sunken" />;
  if (!wall.length) return <span className="font-ui text-body-sm font-semibold text-fg-2">{t("wish.first_ask")}</span>;
  return (
    <div className="relative overflow-hidden rounded-card bg-[#D9E2DA] px-3 pb-7 pt-3">
      <ul className="flex flex-wrap items-end gap-2">
        {wall.slice(0, 12).map((w, i) => (
          <li key={`${w.artwork_id}-${i}`} title={[w.title, w.artist_name].filter(Boolean).join(" · ")}
            className={cn("bg-[#3A332A] p-[2px]", w.mine && "outline outline-[3px] outline-offset-1 outline-mango")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.image} alt={w.title} loading="lazy" decoding="async" className={cn("block object-contain", i % 3 === 0 ? "h-14 w-11" : i % 3 === 1 ? "h-11 w-14" : "h-12 w-10")} />
          </li>
        ))}
      </ul>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-5 bg-[#B89F7A]" />
    </div>
  );
}

/** The end of the list: never a dead end. */
function EndPane({ n, asked, onNotYet }: { n: number; asked: number; onNotYet?: () => void }) {
  const { t, tn, locale } = useT();
  const notYet = n - asked;
  return (
    <div className="flex flex-col items-start gap-4 py-8">
      <b className="font-display text-[34px] font-extrabold leading-9">{t("wish.seen_all", { n })}</b>
      <span className="font-ui text-body font-semibold text-fg-2">{t("wish.summary", { a: asked, b: notYet })}</span>
      <Link href="/dashboard/places/add" className="am-press flex h-[52px] w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-body font-bold shadow-hard-1">
        <Plus size={18} aria-hidden /> {t("wish.add_love")}
      </Link>
      {onNotYet && notYet > 0 && (
        <button type="button" onClick={onNotYet} className="am-press flex h-[52px] w-full items-center justify-center rounded-control border-outline border-ink bg-surface font-ui text-body font-bold">
          {tn("wish.see_not_yet", notYet)}
        </button>
      )}
    </div>
  );
}

/** Pinned above the tab bar: Keep · Ask for a wall (after asking: Next · Asked · change). */
function ActionBar({ place, next, onAsk, onKeep, onNext }: {
  place: WishPlace; next: WishPlace | null; onAsk: () => void; onKeep: (on: boolean) => void; onNext: () => void;
}) {
  const { t } = useT();
  return (
    <div className="fixed inset-x-0 bottom-[max(var(--tabbar-space,0px),var(--kb,0px))] z-dropdown border-t-hair border-line bg-page px-4 py-3 lg:sticky lg:top-12 lg:order-[-1] lg:border-0 lg:bg-page/95 lg:px-0 lg:py-2">
      <div className="mx-auto flex max-w-[520px] items-center gap-3 lg:ml-auto lg:mr-0 lg:max-w-[440px]">
        {place.asked ? (
          next && (
            <button type="button" onClick={onNext} className="am-press flex h-[52px] max-w-[40%] shrink-0 items-center gap-1 font-ui text-body-sm font-bold">
              <span className="truncate">{next.name}</span> <ChevronRight size={16} aria-hidden className="shrink-0" />
            </button>
          )
        ) : (
          <button type="button" onClick={() => onKeep(!place.kept)} aria-pressed={place.kept}
            className={cn("am-press flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-control border-outline border-ink font-ui text-[10px] font-bold leading-3",
              place.kept ? "bg-ink text-on-inverse" : "bg-surface")}>
            {place.kept ? <BookmarkCheck size={19} className="text-mango" aria-hidden /> : <Bookmark size={19} aria-hidden />}
            {place.kept ? t("wish.kept") : t("wish.keep")}
          </button>
        )}
        <button type="button" onClick={onAsk}
          className={cn("am-press flex h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-control border-outline border-ink font-ui text-body font-bold",
            place.asked ? "bg-surface" : "bg-mango shadow-hard-1")}>
          {place.asked
            ? <span className="truncate">✓ {t("wish.change")}</span>
            : <><Heart size={18} fill="currentColor" aria-hidden /> {t("wish.ask")}</>}
        </button>
      </div>
    </div>
  );
}
