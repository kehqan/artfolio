"use client";
// Walls: a venue's one page about its walls (handoff VE-WALLS).
//   Your open call ("Art for our walls"), live, with Close it (Undo)
//   Offers that need you, one row each
//   On your walls now · Coming up · Wall history, one row each, one level down
// Artists who land here by mistake get pointed to their works.
import { mediumText } from "@/lib/medium";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ImageIcon, Plus, QrCode } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ButtonLink, EmptyState, ListSection, NeverEmpty, Row, Sheet, Skeleton, cn } from "@/components/ui";
import { PostFlow } from "../scene/PostFlow";
import { wallTermsLine, type WallDetails } from "../scene/feed";
import { type WallEntry, isVenueRole } from "@/lib/site";
import { type VenueData, type WallPost, loadVenue } from "@/lib/venue";
import { type DealView, dealLink, isClosed, needsMe } from "@/lib/deals";
import { formatMoney, formatSize, shortDay } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useKept, useRefresh } from "@/lib/kept";

type Pane = null | "now" | "next" | "past";

export default function WallsPage() {
  const { t, tn, locale } = useT();
  const { later } = useJourney();
  // Kept across tab switches (lib/kept).
  const [v, setV] = useKept<VenueData | null>("walls:data", null);
  const [role, setRole] = useKept<string | null | undefined>("walls:role", undefined);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState("");
  const [pane, setPane] = useState<Pane>(null);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const data = await loadVenue(sb, user.id, { works: 0 });
    setRole(data?.profile.role ?? null);
    if (data) setV(data); else setError(t("common.load_failed"));
  }, [t, setRole, setV]);
  useRefresh("walls", load);

  // Close or reopen a call: the card changes now, the database after Undo.
  function setPostStatus(p: WallPost, status: "open" | "closed") {
    const flip = (s: string) => setV(prev => prev && { ...prev, posts: prev.posts.map(x => (x.id === p.id ? { ...x, status: s } : x)) });
    const before = p.status || "open";
    flip(status);
    later({
      title: status === "closed" ? t("walls.closed_toast", { title: p.title }) : t("walls.opened_toast", { title: p.title }),
      commit: async () => { await createClient().from("pool_requests").update({ status, updated_at: new Date().toISOString() }).eq("id", p.id); },
      undo: () => flip(before),
    });
  }

  if (role !== undefined && role !== null && !isVenueRole(role)) {
    return (
      <EmptyState icon={<ImageIcon size={22} aria-hidden />} title={t("walls.not_venue")}
        description={t("walls.not_venue_body")}
        action={<ButtonLink href="/dashboard/works" variant="secondary">{t("walls.to_works")}</ButtonLink>} />
    );
  }

  const open = v?.posts.filter(p => (p.status || "open") === "open") || [];
  const closed = v?.posts.filter(p => (p.status || "open") !== "open") || [];
  const toDo = v ? (v.deals || []).filter(d => !isClosed(d) && needsMe(d, v.me)) : [];
  const nowWorks = v ? v.now.reduce((n, e) => n + e.works.length, 0) : 0;
  const nextChange = v ? [...v.now.map(e => e.end_date), ...v.next.map(e => e.start_date)].filter(Boolean).sort()[0] : null;
  const pastWorks = v ? v.past.reduce((n, e) => n + e.works.length, 0) : 0;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
      <header className="flex items-start justify-between gap-3 pt-2">
        <h1 className="font-display text-display leading-none text-fg">{t("walls.title")}</h1>
        <button type="button" onClick={() => setPosting(true)} aria-label={t("walls.post")}
          className="am-press grid h-12 w-12 shrink-0 place-items-center rounded-control border-outline border-ink bg-surface shadow-hard-1 hover:bg-sunken">
          <Plus size={20} aria-hidden />
        </button>
      </header>
      {error && <p role="alert" className="font-ui text-body-sm text-bad">{error}</p>}

      {/* Your open call(s) */}
      {!v ? <Skeleton className="h-32 w-full rounded-card" /> : open.length ? (
        <ul className="flex flex-col gap-3">
          {open.map(p => <CallCard key={p.id} p={p} onClose={() => setPostStatus(p, "closed")} />)}
        </ul>
      ) : (
        <NeverEmpty exampleLabel={t("common.example")}
          example={<div className="flex flex-col gap-1 pr-16"><span className="font-display text-h3 text-fg">{t("walls.example_title")}</span><span className="font-ui text-body-sm text-fg-3">{t("walls.example_terms")}</span></div>}
          title={t("walls.no_call")} body={t("walls.no_call_body")}
          action={<button type="button" onClick={() => setPosting(true)} className="am-press inline-flex h-12 items-center gap-2 rounded-control border-outline border-ink bg-mango px-5 font-ui text-control font-bold text-on-mango shadow-hard-1"><Plus size={16} aria-hidden /> {t("walls.post")}</button>} />
      )}

      {/* Offers that need you */}
      {v && toDo.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-ui text-h3 font-bold text-fg">{tn("walls.need", toDo.length)}</h2>
          <ul className="am-stagger flex flex-col gap-3">
            {toDo.map(d => <OfferRow key={d.id} d={d} />)}
          </ul>
        </section>
      )}

      {/* What hangs, what's coming, what has hung */}
      {v && (
        <section className="flex flex-col gap-3">
          <h2 className="font-ui text-h3 font-bold text-fg">{t("walls.now")}</h2>
          <ListSection>
            <Row lead={<Stack works={v.now.flatMap(e => e.works)} />} onClick={nowWorks ? () => setPane("now") : undefined} href={nowWorks ? undefined : "/dashboard/artists"}
              title={nowWorks ? [tn("walls.n_works", nowWorks), nextChange && t("walls.next_change", { date: shortDay(nextChange, locale) })].filter(Boolean).join(" · ") : t("walls.free")}
              sub={nowWorks ? undefined : t("walls.free_sub")} />
            {v.next.length > 0 && <Row lead={<Stack works={v.next.flatMap(e => e.works)} />} onClick={() => setPane("next")}
              title={tn("walls.coming", v.next.length)} sub={v.next[0].start_date ? t("walls.from", { date: shortDay(v.next[0].start_date, locale) }) : undefined} />}
            <Row onClick={v.past.length ? () => setPane("past") : undefined}
              title={pastWorks ? tn("walls.history", pastWorks) : t("walls.history_none")}
              sub={pastWorks ? undefined : t("walls.history_none_sub")} chevron={!!v.past.length} />
            {nowWorks > 0 && <Row lead={<span className="grid h-10 w-10 place-items-center rounded-control bg-sunken"><QrCode size={18} aria-hidden /></span>}
              href="/dashboard/labels/make?walls=1&back=/dashboard/walls" title={t("walls.labels")} sub={t("walls.labels_sub")} />}
          </ListSection>
        </section>
      )}

      {closed.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none font-ui text-label font-semibold text-fg-2 hover:text-fg">
            {tn("walls.closed_n", closed.length)}
          </summary>
          <ul className="mt-3 flex flex-col divide-y divide-line rounded-card border-hair border-line bg-surface">
            {closed.map(p => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="truncate font-ui text-body-sm font-semibold text-fg">{p.title}</span>
                <button type="button" onClick={() => setPostStatus(p, "open")} className="am-press shrink-0 font-ui text-label font-semibold text-fg underline underline-offset-4">{t("walls.open_again")}</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Sheet open={!!pane} onClose={() => setPane(null)} title={pane === "now" ? t("walls.now") : pane === "next" ? t("walls.coming_title") : t("walls.history_title")}>
        {v && pane && (
          <ul className="flex flex-col gap-4 pb-2">
            {(pane === "now" ? v.now : pane === "next" ? v.next : v.past).map(e => <ShowRow key={e.deal_id} e={e} />)}
          </ul>
        )}
      </Sheet>
      <PostFlow open={posting} start="walls" onClose={() => setPosting(false)} onPosted={load} />
    </div>
  );
}

function CallCard({ p, onClose }: { p: WallPost; onClose: () => void }) {
  const { t, tn, locale } = useT();
  const terms = wallTermsLine((p.details || {}) as WallDetails, locale);
  return (
    <li className="am-tab-in flex flex-col gap-2 rounded-card border-hair border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-h2 leading-tight text-fg">{p.title}</h2>
        <span className="shrink-0 rounded-pill bg-ok-well px-2.5 py-0.5 font-ui text-caption font-bold text-ok">{t("walls.live")}</span>
      </div>
      {terms && <p className="font-ui text-body-sm text-fg-2">{terms}</p>}
      <div className="mt-1 flex items-center gap-5">
        {p.offers > 0 && <Link href="/dashboard/inbox/deals" className="am-press font-ui text-label font-bold text-fg underline underline-offset-4">{tn("walls.see_offers", p.offers)}</Link>}
        <button type="button" onClick={onClose} className="am-press font-ui text-label font-semibold text-fg underline underline-offset-4">{t("walls.close_it")}</button>
      </div>
    </li>
  );
}

function OfferRow({ d }: { d: DealView }) {
  const { t, locale } = useT();
  const w = d.works[0];
  const title = [w?.title || t("works.untitled"), d.works.length > 1 ? `+ ${d.works.length - 1}` : ""].filter(Boolean).join(" ");
  const line = [d.other?.full_name, mediumText(w?.medium, locale), w?.width_cm && w?.height_cm ? formatSize(w.width_cm, w.height_cm, null, locale) : null,
    w?.wall_terms === "loan" ? null : formatMoney(w?.price, w?.currency)].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={dealLink(d.id)} className="am-press flex items-center gap-4 rounded-card border-hair border-line bg-surface p-3 pr-4 hover:border-ink">
        <span className="block h-20 w-[68px] shrink-0 overflow-hidden rounded-control bg-sunken">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {w?.images?.[0] && <img src={w.images[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-ui text-body font-bold text-fg">{title}</span>
          <span className="line-clamp-2 font-ui text-body-sm text-fg-3">{line}</span>
        </span>
        <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />
      </Link>
    </li>
  );
}

function Stack({ works }: { works: WallEntry["works"] }) {
  const list = works.length ? works : [{ id: "x", title: "", image: null }];
  return (
    <span className="flex shrink-0 -space-x-3">
      {list.slice(0, 3).map(w => (
        <span key={w.id} className="block h-11 w-10 overflow-hidden rounded-chip bg-sunken ring-2 ring-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {w.image && <img src={w.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
        </span>
      ))}
    </span>
  );
}

function ShowRow({ e }: { e: WallEntry }) {
  const { t, locale } = useT();
  const when = [e.start_date && shortDay(e.start_date, locale), e.end_date && shortDay(e.end_date, locale)].filter(Boolean).join(" – ");
  return (
    <li className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        {e.other_username
          ? <Link href={`/${e.other_username}`} className="truncate font-ui text-body font-bold text-fg hover:underline">{e.other_name || t("ve.an_artist")}</Link>
          : <span className="truncate font-ui text-body font-bold text-fg">{e.other_name || t("ve.an_artist")}</span>}
        <span className="shrink-0 font-ui text-caption tabular-nums text-fg-3">{when}</span>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {e.works.map(w => (
          <li key={w.id}>
            <Link href={`/artwork/${w.id}/passport`} className="am-press flex flex-col gap-1">
              <span className={cn("block aspect-[4/5] overflow-hidden rounded-control bg-sunken")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {w.image && <img src={w.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
              </span>
              <span className="truncate font-ui text-caption font-semibold text-fg">{w.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex gap-5">
        <Link href={`/dashboard/labels/make?deal=${e.deal_id}&back=/dashboard/walls`} className="am-press inline-flex items-center gap-1 font-ui text-label font-semibold text-fg-2 hover:text-fg"><QrCode size={14} aria-hidden /> {t("walls.labels")}</Link>
        <Link href={dealLink(e.deal_id)} className="am-press font-ui text-label font-semibold text-fg-2 hover:text-fg">{t("walls.deal")}</Link>
      </div>
    </li>
  );
}
