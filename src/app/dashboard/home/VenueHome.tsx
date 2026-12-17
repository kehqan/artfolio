"use client";
// Home for a venue (handoff VE-HOME). One screen: the one thing that needs
// you, what hangs on your walls now, and two rows that lead on (works you
// could hang, your open call). Every part reads well empty.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ImageIcon, Images, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ListSection, NeverEmpty, Row, RowIcon, Skeleton, cn } from "@/components/ui";
import { PostFlow } from "../scene/PostFlow";
import { type DealView, dealLink, isClosed, needsMe } from "@/lib/deals";
import { type SetupStep, type VenueData, loadVenue, openPosts, placeName, setupDone } from "@/lib/venue";
import { VenueSetup } from "./VenueSetup";
import { NextStepCard } from "@/components/home/NextStepCard";
import { useT } from "@/lib/i18n";
import { greetLine } from "@/lib/czech";
import { formatSize, pragueHour, shortDay } from "@/lib/format";
import { useGlow } from "@/components/home/useGlow";
import { useKept, useRefresh } from "@/lib/kept";

const SEEN_KEY = "artomango.venue-setup-seen";


export function VenueHome() {
  const { t, tn, locale } = useT();
  // Kept across tab switches (lib/kept): Home opens with what it showed last.
  const [v, setV] = useKept<VenueData | null>("home:venue", null);
  const [failed, setFailed] = useState(false);
  const [setup, setSetup] = useState<null | "name" | "photos">(null);
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const data = await loadVenue(sb, user.id, { works: 40 });
    if (!data) { setFailed(true); return null; }
    setV(data);
    return data;
  }, [setV]);

  useRefresh("home:venue", () => load().then(data => {
      if (!data) return;
      // First visit with nothing set up: open the setup steps once.
      const d = setupDone(data);
      let seen = false;
      try { seen = localStorage.getItem(SEEN_KEY) === "1"; } catch {}
      if (!seen && !d.photos && !d.walls && !d.first) {
        try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
        setSetup("name");
      }
    }));

  const deals = v?.deals || [];
  const toDo = v ? deals.filter(d => !isClosed(d) && needsMe(d, v.me)) : [];
  const open = v ? openPosts(v) : [];
  const done = v ? setupDone(v) : null;
  const ready = done ? Object.values(done).every(Boolean) : true;
  const near = v ? v.works.filter(w => w.near).length : 0;
  const glowNeed = useGlow("v_need", v ? toDo.length : null);
  const glowWorks = useGlow("v_works", v ? v.works.length : null);

  if (failed) return <p className="font-ui text-body text-fg-2">{t("common.load_failed")}</p>;

  const place = v ? placeName(v.profile) : "";
  const person = v?.profile.venue_name && v.profile.full_name && v.profile.full_name !== v.profile.venue_name
    ? v.profile.full_name.split(" ")[0] : place;
  const hour = pragueHour();
  const need = toDo.length ? tn("ve.need", toDo.length) : t("home.need_none");
  const lit = (on: boolean, text: string) => (on ? <span className="am-glow">{text}</span> : text);

  // Works hanging now, one tile each.
  const hanging = (v?.now || []).flatMap(e => e.works.map(w => ({ ...w, artist: e.other_name, until: e.end_date })));

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
      <header className="flex flex-col gap-1 pt-2">
        {v ? <h1 className="font-display text-display leading-none text-fg">{greetLine(t, locale, hour, person)}</h1> : <Skeleton className="h-12 w-3/4" />}
        <p className="font-ui text-body text-fg-2">{v ? <>{place && place !== person ? `${place} · ` : ""}{lit(glowNeed && toDo.length > 0, need)}</> : "\u00a0"}</p>
      </header>

      {/* The one card: an artist waiting on you, else the next setup step, else find art. */}
      {!v ? <Skeleton className="h-48 w-full rounded-card" />
        : toDo.length ? <VenueNextDeal d={toDo[0]} more={toDo.length - 1} />
        : done && !ready ? <SetupNext done={done} onStep={s => {
            if (s === "place") setSetup("name");
            else if (s === "photos") setSetup("photos");
            else if (s === "walls") setPosting(true);
          }} />
        : <NextStepCard eyebrow={t("next.next")} icon={<Images size={22} aria-hidden />}
            title={near ? tn("ve.card_near", near, { city: v.city }) : t("ve.card_browse")} line={t("ve.card_browse_line")}
            primary={{ label: t("ve.card_browse_cta"), href: "/dashboard/artists" }} />}

      {/* On your walls */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-h2 leading-tight text-fg">{t("ve.on_walls")}</h2>
          <Link href="/dashboard/walls" className="am-press font-ui text-label font-semibold text-fg-2 hover:text-fg">{t("ve.walls")}</Link>
        </div>
        {!v ? (
          <div className="grid grid-cols-2 gap-3">{[0, 1].map(i => <Skeleton key={i} className="aspect-[4/5] w-full rounded-control" />)}</div>
        ) : hanging.length ? (
          <ul className="am-stagger grid grid-cols-2 gap-3">
            {hanging.slice(0, 4).map(w => (
              <li key={w.id}>
                <Link href={`/artwork/${w.id}/passport`} className="am-press flex flex-col gap-1.5">
                  <span className="block aspect-[4/5] overflow-hidden rounded-control border-hair border-line bg-sunken">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {w.image ? <img src={w.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      : <span className="grid h-full place-items-center text-fg-3"><ImageIcon size={20} aria-hidden /></span>}
                  </span>
                  <span className="truncate font-ui text-label font-semibold text-fg">{w.title}</span>
                  <span className="truncate font-ui text-caption text-fg-3">
                    {[w.artist, w.until && t("ve.until", { date: shortDay(w.until, locale) })].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <NeverEmpty exampleLabel={t("common.example")}
            example={<div className="flex items-center gap-3 pr-16"><span className="h-16 w-14 rounded-control bg-mango-soft" /><span className="flex flex-col"><span className="font-ui text-label font-semibold text-fg">{t("add.title_ph")}</span><span className="font-ui text-caption text-fg-3">Lena N. · {t("ve.until", { date: shortDay(new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), locale) })}</span></span></div>}
            title={t("ve.walls_free")} body={t("ve.walls_free_body")} />
        )}
      </section>

      <ListSection>
        {v ? <>
          <Row lead={<RowIcon tone="mango"><Images size={18} aria-hidden /></RowIcon>} href="/dashboard/artists"
            title={lit(glowWorks && v.works.length > 0, v.works.length ? tn("ve.row_works", v.works.length) : t("ve.row_works_none"))}
            sub={near ? tn("ve.row_works_near", near, { city: v.city }) : t("ve.row_works_sub")} />
          <Row lead={<RowIcon tone="mango"><Store size={18} aria-hidden /></RowIcon>}
            {...(open.length ? { href: "/dashboard/walls" } : { onClick: () => setPosting(true) })}
            title={open.length ? open[0].title : t("ve.row_call_none")}
            sub={open.length ? tn("ve.row_call_offers", open[0].offers) : t("ve.row_call_none_sub")} />
        </> : <li className="p-4"><Skeleton className="h-10 w-full" /></li>}
      </ListSection>

      {v && (
        <VenueSetup open={!!setup} data={v} start={setup || "name"} onClose={() => setSetup(null)} onSaved={load}
          onPostWalls={() => { setSetup(null); setPosting(true); }}
          onBrowse={() => { setSetup(null); window.location.href = "/dashboard/artists"; }} />
      )}
      <PostFlow open={posting} start="walls" onClose={() => setPosting(false)} onPosted={load} />
    </div>
  );
}

// ── Next step ───────────────────────────────────────────────────────
export function VenueNextDeal({ d, more }: { d: DealView; more: number }) {
  const { t, tn, locale } = useT();
  const who = d.other?.full_name || t("ve.an_artist");
  const n = d.artwork_ids.length;
  const title = d.status === "sent" ? tn("ve.offered", n, { who })
    : d.status === "interested" ? t("ve.send_agreement", { who }) : t("ve.your_agreement", { who });
  const w = d.works[0];
  const line = d.status === "sent"
    ? [d.post?.title && t("ve.for_post", { post: d.post.title }), w?.width_cm && w?.height_cm ? formatSize(w.width_cm, w.height_cm, null, locale) : null].filter(Boolean).join(" · ") || t("ve.offered_line")
    : d.status === "interested" ? t("ve.interested_line", { who }) : t("ve.sign_line");
  const label = d.status === "sent" ? t("ve.see_offer") : d.status === "interested" ? t("ve.send_agreement_cta") : t("ve.open_agreement");
  return <NextStepCard tone="mango" eyebrow={more > 0 ? t("ve.turn_more", { n: more }) : t("ve.turn")}
    image={w?.images?.[0] ?? null} title={title} line={line} primary={{ label, href: dealLink(d.id) }} />;
}

/** Not ready yet: the next of the four setup steps, with the rest as progress. */
export function SetupNext({ done, onStep }: { done: Record<SetupStep, boolean>; onStep: (s: SetupStep) => void }) {
  const { t } = useT();
  const order: SetupStep[] = ["place", "photos", "walls", "first"];
  const next = order.find(s => !done[s]) || "first";
  const k = (s: SetupStep, part: string) => t(`ve.setup.${s}.${part}` as Parameters<typeof t>[0]);
  return <NextStepCard eyebrow={t("ve.setup.tag")} icon={next === "photos" ? <ImageIcon size={22} aria-hidden /> : next === "first" ? <Check size={22} aria-hidden /> : <Store size={22} aria-hidden />}
    title={k(next, "title")} line={k(next, "line")}
    primary={next === "first" ? { label: k(next, "cta"), href: "/dashboard/artists" } : { label: k(next, "cta"), onClick: () => onStep(next) }}
    progress={order.map(s => ({ label: k(s, "short"), done: done[s] }))} />;
}

