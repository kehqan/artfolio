"use client";
// Works (handoff AR-WORKS, I1-I3): Works IS the inventory. One page of
// folding groups (Needs one detail, Available, On a wall, Reserved, Sold,
// In the studio, Archived) with status worked out from deals and sales.
// Grid | List only changes how a group shows; search is plain words
// ("blue", "2025", "Mlýnek", "under 12 500").
import { type KindFields, workSize } from "@/lib/art-kind";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { growTo } from "@/lib/grow";
import { useRouter } from "next/navigation";
import { Archive, ArrowRight, BadgeCheck, Check, ChevronRight, Download, EyeOff, ImageIcon, LayoutGrid, List as ListIcon, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ButtonLink, NeverEmpty, SearchField, Segmented, Skeleton, cn } from "@/components/ui";
import { formatPrice } from "@/lib/artwork-stage";
import { formatKc, formatSize, shortDay } from "@/lib/format";
import { loadStats } from "@/lib/labels";
import type { ArtistHomeState } from "@/components/home/ArtistNextStep";
import {
  ArchivedFace, CertChip, ChecklistCard, DotKey, DotRow, NeedsFace, PriceTag, ReservedFace, ScanBadge, ShelfFace,
  SHELL, SoldFace, StageChip, StudioFace, WallFace, MUST, type CheckKey, type Checks, type Hold,
} from "@/components/works/GroupWidgets";
import { wallReady, type PlaceArtwork } from "@/lib/places";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { useMarkSold } from "@/components/sold/useMarkSold";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useKept, useRefresh } from "@/lib/kept";
import { ONLY_ME, readyForPublic } from "@/lib/visibility";
import { isForSaleNow, type SiteWork } from "@/lib/site";
import { fold } from "@/lib/fold";
import { mediumText } from "@/lib/medium";

type Work = PlaceArtwork & KindFields & { year?: number | null; description?: string | null; created_at: string; updated_at?: string | null; onlyMe?: boolean };
/** What the group widgets need besides the works themselves. */
type Extra = {
  months: number[]; lastSold: { title: string; date: string | null } | null;
  sold: [string, { price: string | null; date: string | null; cert: string | null }][];
  holds: (Hold & { artwork: string })[];
  scans: [string, number][] | null;
};
const NO_EXTRA: Extra = { months: Array(12).fill(0), lastSold: null, sold: [], holds: [], scans: null };
type GroupKey = "needs" | "available" | "wall" | "reserved" | "sold" | "studio" | "archived";
type View = "grid" | "list";

// Display order: what needs a hand first, then what is out working.
const ORDER: GroupKey[] = ["needs", "reserved", "available", "wall", "sold", "studio", "archived"];
const VIEW_KEY = "am_works_view";
const OPEN_KEY = "am_works_open";

function groupOf(w: Work, onWall: Map<string, string>): GroupKey {
  const st = (w.status || "").toLowerCase();
  if (st === "archived") return "archived";
  if (st === "sold") return "sold";
  if (st === "reserved") return "reserved";
  if (onWall.has(w.id)) return "wall";
  if (st === "concept" || st === "in_progress") return "studio";
  if (!wallReady(w)) return "needs";
  return "available";
}

/** The mini checklist: each detail's value, or null when it's missing. */
function checksOf(w: Work, t: (k: MessageKey, v?: Record<string, string | number>) => string): Checks {
  const n = w.images?.length || 0;
  return {
    photo: n ? (n === 1 ? t("works.c.photo_one") : t("works.c.photo_n", { n })) : null,
    size: sizeOf(w),
    price: w.price != null ? formatPrice(w.price, w.currency) : w.wall_terms === "loan" ? t("works.c.loan")
      : w.sale_method === "price_on_request" ? t("add.on_request") : w.sale_method === "not_for_sale" ? t("add.not_for_sale") : null,
    title: w.title && w.title !== "Untitled" ? w.title : null,
    medium: w.medium || null,
    year: w.year ? String(w.year) : null,
    story: w.description ? t("works.c.story_yes") : null,
  };
}

// The whole size (depth, ⌀, weight, a set), the same as everywhere else (lib/art-kind).
const sizeOf = (w: Work, locale: "cs" | "en" = "cs") => (w.width_cm && w.height_cm ? workSize(w, locale) : null);

/** "under 12 500", "pod 8000", "do 10 000 Kč" → max price; the rest is words. */
function parseQuery(q: string) {
  let max: number | null = null;
  const rest = q.replace(/\b(under|below|pod|do|max)\s*([\d\s.,]+)\s*(kč|czk|eur|€)?/i, (_, __, num) => {
    const n = Number(String(num).replace(/[\s.,]/g, ""));
    if (n > 0) max = n;
    return " ";
  }).trim().toLowerCase();
  return { max: max as number | null, words: rest.split(/\s+/).filter(Boolean) };
}

export default function WorksPage() {
  const { t, tn, locale } = useT();
  // Kept across tab switches (lib/kept): Works opens with what was there.
  const [works, setWorks] = useKept<Work[] | null>("works:list", null);
  const [wallPairs, setWallPairs] = useKept<[string, string][]>("works:wall", []);
  const onWall = useMemo(() => new Map(wallPairs), [wallPairs]);
  const [soldYear, setSoldYear] = useKept<number>("works:soldYear", 0);
  const [extra, setExtra] = useKept<Extra>("works:extra", NO_EXTRA);
  // Places that want art: known if Home has loaded (no extra load here).
  const [home] = useKept<ArtistHomeState | null>("home:artist", null);
  const [view, setView] = useState<View>("grid");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  // Long-press picks works (I5): ticks appear, a dark bar rises with actions.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const { later } = useJourney();
  const markSold = useMarkSold();

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY); if (v === "list" || v === "grid") setView(v);
      const o = localStorage.getItem(OPEN_KEY); if (o) setOpen(JSON.parse(o));
    } catch { /* private mode */ }
  }, []);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const yearStart = `${new Date().getFullYear()}-01-01`;
    const [{ data: ws }, { data: deals }, { data: sales }] = await Promise.all([
      // Every column of your own works: objects and prints carry more (lib/art-kind).
      sb.from("artworks").select("*").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("deals").select("artwork_ids,venue_id,status").eq("artist_id", user.id).eq("status", "signed"),
      sb.from("sales").select("id,artwork_id,sale_price,currency,status,sale_date").eq("user_id", user.id).ilike("status", "completed").order("sale_date", { ascending: false }).limit(300),
    ]);
    // Which place each work hangs at (signed deals).
    const venueIds = Array.from(new Set((deals || []).map((d: any) => d.venue_id)));
    const names = new Map<string, string>();
    if (venueIds.length) {
      const { data: ps } = await sb.from("profiles").select("id,full_name").in("id", venueIds);
      (ps || []).forEach((p: any) => names.set(p.id, p.full_name || ""));
    }
    const wall = new Map<string, string>();
    (deals || []).forEach((d: any) => (d.artwork_ids || []).forEach((id: string) => wall.set(id, names.get(d.venue_id) || "")));
    setWallPairs(Array.from(wall.entries()));
    // Completed sales of works in Works only: the Sold group counts these works,
    // so its sum is theirs too (a sale of a work not in Artomango is in Sales).
    const mineIds = new Set(((ws || []) as { id: string }[]).map(w => w.id));
    const done = ((sales || []) as any[]).filter(s => String(s.status || "").toLowerCase() === "completed" && s.artwork_id && mineIds.has(s.artwork_id));
    const thisYear = done.filter(s => s.sale_date && s.sale_date >= yearStart && (!s.currency || String(s.currency).toUpperCase() === "CZK"));
    setSoldYear(thisYear.reduce((n: number, s: any) => n + (Number(s.sale_price) || 0), 0));
    const months = Array(12).fill(0);
    thisYear.forEach(s => { months[new Date(s.sale_date).getMonth()] += Number(s.sale_price) || 0; });
    const list = (ws || []) as Work[];
    setWorks(list);
    // "Only me" works get a small eye mark. Asked on its own so Works still
    // loads if the column isn't there yet (database/migrations/20261214_only_me.sql).
    sb.from("artworks").select("id").eq("user_id", user.id).eq("visibility_online", ONLY_ME).then(({ data, error }) => {
      if (error || !data?.length) return;
      const hidden = new Set((data as { id: string }[]).map(r => r.id));
      setWorks(l => l && l.map(w => (hidden.has(w.id) ? { ...w, onlyMe: true } : w)));
    });
    // The rest only dresses the widgets: if it fails, the page still works.
    try {
      const ids = list.map(w => w.id);
      const titleOf = new Map(list.map(w => [w.id, w.title || ""]));
      const [{ data: certs }, { data: holds }, { data: labels }] = await Promise.all([
        sb.from("certificates").select("artwork_id,number").eq("artist_id", user.id).is("revoked_at", null),
        sb.from("sales").select("id,artwork_id,sale_price,currency,reserved_until,buyer_claimed_at").eq("user_id", user.id).ilike("status", "pending").not("public_code", "is", null),
        ids.length ? sb.from("wall_labels").select("id,artwork_id").in("artwork_id", ids) : Promise.resolve({ data: [] as any[] }),
      ]);
      const certOf = new Map(((certs || []) as any[]).map(c => [c.artwork_id, c.number as string]));
      const soldMap = new Map<string, { price: string | null; date: string | null; cert: string | null }>();
      done.forEach(s => { if (s.artwork_id && !soldMap.has(s.artwork_id)) soldMap.set(s.artwork_id, { price: formatPrice(s.sale_price, s.currency), date: s.sale_date, cert: certOf.get(s.artwork_id) || null }); });
      const first = done.find(s => s.artwork_id && titleOf.has(s.artwork_id));
      let scans: [string, number][] | null = null;
      const ls = (labels || []) as { id: string; artwork_id: string }[];
      if (ls.length) {
        const rows = await loadStats(sb, ls.map(l => l.id));
        const art = new Map(ls.map(l => [l.id, l.artwork_id]));
        const week = Date.now() - 7 * 864e5;
        const per: Record<string, number> = {};
        rows.forEach(r => { if (r.action === "scan" && new Date(r.hour).getTime() > week) { const a = art.get(r.label_id)!; per[a] = (per[a] || 0) + r.n; } });
        scans = ls.map(l => [l.artwork_id, per[l.artwork_id] || 0]);
      }
      setExtra({
        months, sold: Array.from(soldMap.entries()), scans,
        lastSold: first ? { title: titleOf.get(first.artwork_id) || "", date: first.sale_date || null } : null,
        holds: ((holds || []) as any[]).map(h => {
          const w = list.find(x => x.id === h.artwork_id);
          return { id: h.id, artwork: h.artwork_id, title: w?.title || "", img: w?.images?.[0] || null, price: formatPrice(h.sale_price, h.currency),
            hours: h.reserved_until ? (new Date(h.reserved_until).getTime() - Date.now()) / 36e5 : null, claimed: !!h.buyer_claimed_at };
        }),
      });
    } catch { setExtra(e => ({ ...e, months })); }
  }, [setWallPairs, setSoldYear, setWorks, setExtra]);
  useRefresh("works", load);

  const groups = useMemo(() => {
    const g: Record<GroupKey, Work[]> = { needs: [], available: [], wall: [], reserved: [], sold: [], studio: [], archived: [] };
    (works || []).forEach(w => g[groupOf(w, onWall)].push(w));
    return g;
  }, [works, onWall]);

  const parsed = useMemo(() => parseQuery(q), [q]);
  const results = useMemo(() => {
    if (!q.trim() || !works) return null;
    return works.filter(w => {
      if (parsed.max != null && !(w.price != null && Number(w.price) <= parsed.max && groupOf(w, onWall) === "available")) return false;
      const hay = fold([w.title, w.medium, w.year, onWall.get(w.id), t(`works.g.${groupOf(w, onWall)}` as MessageKey)].filter(Boolean).join(" "));
      return parsed.words.every(word => hay.includes(fold(word)));
    });
  }, [q, works, parsed, onWall, t]);

  function changeView(v: View) {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ }
  }
  function toggle(k: GroupKey) {
    setOpen(o => {
      const next = { ...o, [k]: !o[k] };
      try { localStorage.setItem(OPEN_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  const scanOf = useMemo(() => {
    if (!extra.scans) return null;
    const m = new Map<string, number>();
    extra.scans.forEach(([id, n]) => m.set(id, (m.get(id) || 0) + n));
    return m;
  }, [extra.scans]);
  const holdOf = useMemo(() => new Map(extra.holds.map(h => [h.artwork, h])), [extra.holds]);
  const soldOf = useMemo(() => new Map(extra.sold), [extra.sold]);

  /** "Missing: size, price" for a work in Needs. */
  function missLine(w: Work) {
    const c = checksOf(w, t);
    const m = MUST.filter(k => c[k] == null).map(k => t(`works.c.${k}` as "works.c.photo").toLowerCase());
    return m.length ? t("works.w.missing", { what: m.join(", ") }) : null;
  }

  /** The folded widget for a group. */
  function face(k: GroupKey, list: Work[]): ReactNode {
    const pics = list.map(w => w.images?.[0] || null);
    if (k === "needs") {
      const miss: Partial<Record<CheckKey, number>> = {};
      list.forEach(w => { const c = checksOf(w, t); MUST.forEach(m => { if (c[m] == null) miss[m] = (miss[m] || 0) + 1; }); });
      return <NeedsFace n={list.length} miss={miss} pics={pics} />;
    }
    if (k === "reserved") {
      const holds: Hold[] = list.map(w => holdOf.get(w.id) || { id: w.id, title: w.title || t("works.untitled"), img: w.images?.[0] || null, price: formatPrice(w.price, w.currency), hours: null, claimed: false });
      holds.sort((a, b) => Number(b.claimed) - Number(a.claimed) || (a.hours ?? 1e9) - (b.hours ?? 1e9));
      return <ReservedFace holds={holds} />;
    }
    if (k === "available") {
      const czk = list.filter(w => w.price != null && (!w.currency || w.currency.toUpperCase() === "CZK")).map(w => Number(w.price));
      const sum = czk.reduce((n, x) => n + x, 0);
      return <ShelfFace n={list.length} total={sum ? formatKc(sum) : null} min={czk.length ? formatKc(Math.min(...czk)) : null} max={czk.length ? formatKc(Math.max(...czk)) : null}
        // Cheapest on the left, dearest on the right: the "from … up to …" line under the shelf reads true.
        pics={[...list].sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0)).map(w => ({ src: w.images?.[0] || null, w: w.width_cm, h: w.height_cm }))} />;
    }
    if (k === "wall") {
      const per: Record<string, number> = {};
      list.forEach(w => { const p = onWall.get(w.id) || "—"; per[p] = (per[p] || 0) + 1; });
      const top = Object.entries(per).sort((a, b) => b[1] - a[1])[0]?.[0] || "—";
      const scans = scanOf ? list.reduce((n, w) => n + (scanOf.get(w.id) || 0), 0) : null;
      return <WallFace n={list.length} place={top} places={Object.keys(per).length} scans={scans} pics={pics} />;
    }
    if (k === "sold") {
      const last = extra.lastSold || (list[0] ? { title: list[0].title || t("works.untitled"), date: null } : null);
      return <SoldFace n={list.length} sum={soldYear > 0 ? formatKc(soldYear) : null} pics={pics}
        last={last ? t("works.w.last", { title: last.title, date: last.date ? shortDay(last.date, locale) : "" }).replace(/ · $/, "") : null} />;
    }
    if (k === "studio") {
      const ideas = list.filter(w => (w.status || "").toLowerCase() === "concept");
      const working = list.filter(w => (w.status || "").toLowerCase() !== "concept");
      return <StudioFace ideas={ideas.length} working={working.length} pics={pics} />;
    }
    return <ArchivedFace n={list.length} pics={pics} />;
  }

  /** What's under the face when a group opens: a mini widget per work. */
  function tile(k: GroupKey, w: Work): { overlay?: ReactNode; below?: ReactNode; href?: string } {
    // Everything a tile says sits under the picture, never on it.
    if (k === "available") { const p = formatPrice(w.price, w.currency); return { below: <>{p && <PriceTag price={p} />}<TileLine>{[sizeOf(w, locale), w.year].filter(Boolean).join(" · ")}</TileLine></> }; }
    if (k === "wall") { const n = scanOf?.get(w.id); return { below: <><TileLine>{onWall.get(w.id)}</TileLine>{n != null && <ScanBadge n={n} />}</> }; }
    if (k === "reserved") { const h = holdOf.get(w.id); const left = h && !h.claimed && h.hours != null ? Math.max(0, Math.round(h.hours)) : null; return { below: <TileLine>{[h?.price || formatPrice(w.price, w.currency), h?.claimed ? t("works.w.says_paid") : left != null ? t("works.w.held_h", { h: left }) : null].filter(Boolean).join(" · ")}</TileLine>, href: "/dashboard/sales" }; }
    if (k === "sold") { const s = soldOf.get(w.id); return { below: <>{s && <TileLine>{[s.price, s.date ? shortDay(s.date, locale) : null].filter(Boolean).join(" · ")}</TileLine>}{s?.cert && <CertChip number={s.cert} />}</> }; }
    if (k === "studio") return { below: <StageChip idea={(w.status || "").toLowerCase() === "concept"} />, href: `/dashboard/artworks/${w.id}/edit?pane=status&from=works` };
    return {};
  }

  // "For sale" the way the public page counts it (lib/site isForSaleNow), so
  // Works, Your site and the public page show the same number.
  const available = (works || []).filter(w => isForSaleNow(w as SiteWork) && !(w as { onlyMe?: boolean }).onlyMe && readyForPublic(w)).length;
  const total = works?.length ?? 0;

  const pick = useMemo(() => ({
    on: !!picked,
    has: (id: string) => !!picked?.has(id),
    start: (id: string) => { try { navigator.vibrate?.(10); } catch { /* no haptics */ } setPicked(new Set([id])); },
    toggle: (id: string) => setPicked(p => { if (!p) return p; const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n.size ? n : null; }),
  }), [picked]);

  // Every bulk change: the screen changes at once, Undo for 5 s, then it is saved.
  function bulkStatus(status: "archived" | "sold") {
    if (!picked || !works) return;
    const ids = Array.from(picked);
    const before = new Map(works.filter(w => ids.includes(w.id)).map(w => [w.id, w.status]));
    const apply = () => { setWorks(ws => (ws || []).map(w => (ids.includes(w.id) ? { ...w, status } : w))); setPicked(null); };
    const undo = () => setWorks(ws => (ws || []).map(w => (before.has(w.id) ? { ...w, status: before.get(w.id) as string } : w)));
    // Sold goes through one tap Sold: the sale is recorded and offers,
    // labels and places update with it (components/sold/useMarkSold.ts).
    if (status === "sold") {
      markSold(works.filter(w => ids.includes(w.id)), { apply, revert: undo });
      return;
    }
    apply();
    later({
      title: t("works.bulk.archived", { n: ids.length }),
      commit: async () => { await createClient().from("artworks").update({ status }).in("id", ids); },
      undo,
    });
  }
  function bulkExport() {
    if (!picked || !works) return;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = works.filter(w => picked.has(w.id)).map(w => [w.title, w.year, w.medium, w.width_cm, w.height_cm, w.price, w.currency || "CZK", t(`works.g.${groupOf(w, onWall)}` as MessageKey), onWall.get(w.id) || ""].map(esc).join(","));
    const csv = "\uFEFF" + ["title,year,medium,width_cm,height_cm,price,currency,status,place", ...rows].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "artomango-works.csv"; a.click();
    setPicked(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-5 lg:max-w-[1120px]">
      <header className="flex items-start justify-between gap-3 pt-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-display leading-none text-fg">{t("works.title")}</h1>
          <p className="font-ui text-body text-fg-2">
            {works ? [tn("works.count", total), available ? t("works.for_sale_n", { n: available }) : null].filter(Boolean).join(" · ") : " "}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {total > 0 && (
            <Segmented label={t("works.view")} value={view} onChange={changeView}
              options={[{ value: "grid", label: t("works.grid"), icon: <LayoutGrid size={17} /> }, { value: "list", label: t("works.list"), icon: <ListIcon size={17} /> }]} />
          )}
          <ButtonLink href="/dashboard/artworks/new" variant="secondary" className="am-press shadow-hard-1">
            <Plus size={18} aria-hidden /> {t("works.add")}
          </ButtonLink>
        </div>
      </header>

      {works === null ? (
        <div className="flex flex-col gap-3">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-[88px] w-full rounded-card" />)}</div>
      ) : total === 0 ? (
        <NeverEmpty
          example={<div className="grid grid-cols-3 gap-2">{["#1F3A5F", "#E9DFC4", "#C65A2E"].map(c => <div key={c} className="aspect-[4/5] rounded-control" style={{ background: c }} />)}</div>}
          title={t("works.empty_title")} body={t("works.empty_body")}
          action={<ButtonLink href="/dashboard/artworks/new" variant="primary" className="am-press"><Plus size={18} aria-hidden /> {t("next.first_cta")}</ButtonLink>} />
      ) : (
        <>
          <SearchField value={q} onChange={setQ} placeholder={t("works.search")} className="h-12 rounded-card" />

          {results ? (
            <section className="am-tab-in flex flex-col gap-3" aria-live="polite">
              {parsed.max != null && (
                <button type="button" onClick={() => setQ("")} className="am-press inline-flex w-fit items-center gap-2 rounded-pill bg-ink px-4 py-2 font-ui text-label font-semibold text-surface">
                  {t("works.g.available")} · {t("works.under", { price: formatKc(parsed.max) || "" })} <X size={14} aria-hidden />
                </button>
              )}
              {results.length ? (
                <>
                  <ColHeads />
                  <ul className="am-stagger flex flex-col border-t-hair border-line">
                    {results.map(w => <WorkRow key={w.id} w={w} badge={groupOf(w, onWall)} pick={pick} />)}
                  </ul>
                  <p className="font-ui text-body-sm text-fg-3">{tn("works.results", results.length)} · {t("works.results_offer")}</p>
                </>
              ) : (
                <NeverEmpty title={t("works.no_match", { q })} body={t("works.no_match_body")}
                  action={<button type="button" onClick={() => setQ("")} className="am-press font-ui text-control font-semibold text-fg underline decoration-mango decoration-2 underline-offset-4">{t("works.clear")}</button>} />
              )}
            </section>
            ) : view === "list" ? (
            // List: every work as a row under a plain heading. Nothing folded,
            // no summaries (round 2 testers: the switch "did nothing").
            <div className="am-stagger flex flex-col gap-6">
              {ORDER.filter(k => groups[k].length).map(k => (
                <section key={k} className="flex flex-col">
                  <h2 className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t(`works.g.${k}` as MessageKey)} · {groups[k].length}</h2>
                  <ColHeads />
                  <ul className="flex flex-col border-t-hair border-line">
                    {groups[k].map(w => <WorkRow key={w.id} w={w} pick={pick} note={k === "needs" ? missLine(w) : k === "wall" ? onWall.get(w.id) : undefined} />)}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            // Laptop: groups sit in two columns; an opened group takes the
            // whole width so its works get room (round 2 testers).
            <div className="am-stagger flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
              {ORDER.filter(k => groups[k].length).map(k => {
                const isOpen = !!open[k] || (pick.on && groups[k].some(w => pick.has(w.id)));
                const near = home?.near?.length ?? null;
                return (
                  <div key={k} className={cn(isOpen || k === "needs" ? "lg:col-span-2" : "")}>
                  <Group k={k} list={groups[k]} face={face(k, groups[k])} tile={w => tile(k, w)} checks={w => checksOf(w, t)}
                    open={isOpen} onToggle={() => toggle(k)} view={view} pick={pick}
                    after={k === "available" ? (
                      <Link href="/dashboard/places" className="am-press mx-4 mb-4 inline-flex w-fit items-center gap-2 rounded-pill border-outline border-ink bg-mango px-3.5 py-2 font-ui text-label font-bold text-on-mango sm:mx-5">
                        {near ? tn("works.w.places_want", near) : t("works.w.where_go")} <ArrowRight size={16} aria-hidden />
                      </Link>
                    ) : null} />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {picked && (
        <div className="am-bar-up fixed inset-x-3 z-nav mx-auto flex max-w-[560px] items-center gap-1 rounded-card bg-ink p-2 pl-4 text-on-inverse shadow-hard-2 lg:left-[calc(var(--shell-rail)+12px)]"
          style={{ bottom: "calc(var(--tabbar-space, 0px) + 12px)" }} role="toolbar" aria-label={t("works.bulk.label")}>
          <span className="mr-auto font-ui text-label font-bold tabular-nums">{t("works.bulk.n", { n: picked.size })}</span>
          <BarBtn icon={<Archive size={18} aria-hidden />} label={t("works.bulk.archive")} onClick={() => bulkStatus("archived")} />
          <BarBtn icon={<BadgeCheck size={18} aria-hidden />} label={t("works.bulk.mark_sold")} onClick={() => bulkStatus("sold")} />
          <BarBtn icon={<Download size={18} aria-hidden />} label={t("works.bulk.export")} onClick={bulkExport} />
          <button type="button" onClick={() => setPicked(null)} aria-label={t("works.bulk.cancel")} className="am-press grid h-11 w-11 place-items-center rounded-pill hover:bg-white/10"><X size={18} aria-hidden /></button>
        </div>
      )}
    </div>
  );

}

function BarBtn({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="am-press flex h-11 flex-col items-center justify-center gap-0.5 rounded-control px-2.5 font-ui text-[11px] font-semibold hover:bg-white/10">
      {icon}<span>{label}</span>
    </button>
  );
}

type Pick = { on: boolean; has: (id: string) => boolean; start: (id: string) => void; toggle: (id: string) => void };

/** Press and hold (450 ms) to start picking; while picking, a tap ticks instead of opening. */
function usePress(id: string, pick: Pick, href?: string) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return {
    onPointerDown: () => { fired.current = false; if (pick.on) return; timer.current = setTimeout(() => { fired.current = true; pick.start(id); }, 450); },
    onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => {
      if (fired.current || pick.on) { e.preventDefault(); if (!fired.current) pick.toggle(id); fired.current = false; return; }
      if (href) return; // a plain link (edit row, Sales)
      growTo(e, router, `/dashboard/artworks/${id}`, e.currentTarget.querySelector("[data-thumb]"));
    },
  };
}

function Tick({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cn("absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-pill border-outline border-ink transition-colors duration-fast",
      on ? "am-pop bg-mango text-on-mango" : "bg-surface/90 text-transparent")}>
      <Check size={13} strokeWidth={3} />
    </span>
  );
}

function TileLine({ children }: { children: ReactNode }) {
  return children ? <span className="truncate font-ui text-caption text-fg-2">{children}</span> : null;
}

function GridItem({ w, pick, overlay, below, href, dashed, grey }: { w: Work; pick: Pick; overlay?: ReactNode; below?: ReactNode; href?: string; dashed?: boolean; grey?: boolean }) {
  const { t } = useT();
  const press = usePress(w.id, pick, href);
  const on = pick.has(w.id);
  return (
    <li>
      <Link href={href || `/dashboard/artworks/${w.id}`} {...press} aria-pressed={pick.on ? on : undefined}
        className={cn("am-press group flex select-none flex-col gap-1 transition-transform duration-fast [-webkit-touch-callout:none]", on && "scale-[1.02]")}>
        <span className="relative block">
          <Thumb src={w.images?.[0]} className={cn("aspect-[4/5] w-full transition-shadow duration-fast",
            dashed && "opacity-80", grey && "opacity-60", on && "outline outline-2 outline-offset-2 outline-ink")} />
          {!pick.on && overlay}
          {!pick.on && w.onlyMe && <OnlyMeMark />}
          {pick.on && <Tick on={on} />}
        </span>
        <span className="truncate font-ui text-label font-semibold text-fg">{w.title || t("works.untitled")}</span>
        {below}
      </Link>
    </li>
  );
}


function Group({ k, list, face, tile, checks, after, open, onToggle, view, pick }: {
  k: GroupKey; list: Work[]; face: ReactNode; tile: (w: Work) => { overlay?: ReactNode; below?: ReactNode; href?: string };
  checks: (w: Work) => Checks; after?: ReactNode; open: boolean; onToggle: () => void; view: View; pick: Pick;
}) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const [one, setOne] = useState<string | null>(null);
  const shown = all ? list : list.slice(0, 6);
  return (
    <section className={cn("relative overflow-hidden rounded-card", SHELL[k])}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${t(`works.g.${k}` as MessageKey)}, ${list.length}`}
        className={cn("am-press relative block w-full text-left", k === "archived" ? "px-4 py-3.5" : "p-4 sm:p-5", open && "[&_[data-strip]]:hidden")}>
        {face}
        {k !== "archived" && <ChevronRight size={18} aria-hidden className={cn("absolute right-3 top-3.5 text-fg-3 transition-transform duration-200", open && "rotate-90")} />}
      </button>
      {after}
      {/* Folds open and shut (200 ms) instead of popping. */}
      <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
        aria-hidden={!open} {...(!open ? ({ inert: "" } as object) : {})}>
        <div className="min-h-0 overflow-hidden">
        <div className={cn("transition-opacity duration-200", open ? "opacity-100" : "opacity-0", "px-4 pb-4 sm:px-5")}>
          {k === "needs" ? (
            list.length <= 2 ? (
              <div className="flex flex-col gap-3">{list.map(w => <ChecklistCard key={w.id} id={w.id} title={w.title || t("works.untitled")} img={w.images?.[0]} checks={checks(w)} />)}</div>
            ) : (
              <div className="flex flex-col gap-2">
                <DotKey />
                {shown.map(w => (
                  <div key={w.id} className="flex flex-col gap-2">
                    <DotRow title={w.title || t("works.untitled")} img={w.images?.[0]} checks={checks(w)} open={one === w.id} onToggle={() => setOne(o => (o === w.id ? null : w.id))} />
                    {one === w.id && <div className="am-tab-in"><ChecklistCard id={w.id} title={w.title || t("works.untitled")} img={w.images?.[0]} checks={checks(w)} /></div>}
                  </div>
                ))}
              </div>
            )
          ) : k === "archived" ? (
            <ul className="flex flex-col gap-2">
              {shown.map(w => (
                <li key={w.id}><Link href={`/dashboard/artworks/${w.id}`} className="am-press flex items-center gap-3 rounded-control bg-sunken/50 p-2">
                  <Thumb src={w.images?.[0]} className="h-12 w-10" />
                  <span className="min-w-0 flex-1 truncate font-ui text-label font-semibold text-fg">{w.title || t("works.untitled")}</span>
                  <span className="shrink-0 font-ui text-caption font-bold text-fg-2">{w.year || ""}</span>
                </Link></li>
              ))}
            </ul>
          ) : view === "grid" ? (
            <ul className={cn("grid gap-x-2.5 gap-y-3", k === "reserved" ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6")}>
              {shown.map(w => { const x = tile(w); return <GridItem key={w.id} w={w} pick={pick} overlay={x.overlay} below={x.below} href={x.href} dashed={k === "studio"} />; })}
            </ul>
          ) : (
            <ul className="flex flex-col border-t-hair border-line">
              {shown.map(w => <WorkRow key={w.id} w={w} pick={pick} />)}
            </ul>
          )}
          {k === "studio" && open && <p className="mt-3 font-ui text-body-sm text-fg-2">{t("works.w.studio_hint")}</p>}
          {list.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} className="am-press mt-3 font-ui text-control font-bold text-fg">{t("common.show_all", { n: list.length })}</button>
          )}
        </div>
        </div>
      </div>
    </section>
  );
}

function WorkRow({ w, badge, pick, note }: { w: Work; badge?: GroupKey; pick: Pick; note?: string | null }) {
  const { t, locale } = useT();
  const press = usePress(w.id, pick);
  const on = pick.has(w.id);
  const line = [formatPrice(w.price, w.currency), sizeOf(w, locale), w.year].filter(Boolean).join(" · ");
  return (
    <li className="border-b-hair border-line">
      <Link href={`/dashboard/artworks/${w.id}`} {...press} aria-pressed={pick.on ? on : undefined}
        className={cn("am-press flex select-none items-center gap-3 py-3 [-webkit-touch-callout:none]", on && "bg-mango-soft")}>
        <span className="relative shrink-0">
          <Thumb src={w.images?.[0]} className="h-14 w-14" />
          {!pick.on && w.onlyMe && <OnlyMeMark />}
          {pick.on && <Tick on={on} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-ui text-body font-semibold text-fg">{w.title || t("works.untitled")}</span>
          {line && <span className="truncate font-ui text-body-sm text-fg-3 lg:hidden">{line}</span>}
          {note && <span className="truncate font-ui text-body-sm text-fg-2">{note}</span>}
        </span>
        {/* Laptop: the same facts as columns you can scan down. */}
        <span className="hidden w-[180px] shrink-0 truncate font-ui text-body-sm text-fg-2 lg:block">{mediumText(w.medium, locale) || "—"}</span>
        <span className="hidden w-[170px] shrink-0 truncate font-ui text-body-sm text-fg-2 lg:block">{sizeOf(w, locale) || "—"}</span>
        <span className="hidden w-[56px] shrink-0 font-ui text-body-sm tabular-nums text-fg-2 lg:block">{w.year || "—"}</span>
        <span className="hidden w-[110px] shrink-0 text-right font-ui text-body-sm font-semibold tabular-nums text-fg lg:block">{formatPrice(w.price, w.currency) || "—"}</span>
        <span className="flex shrink-0 justify-end lg:w-[140px]">
          {badge && <span className={cn("shrink-0 rounded-pill px-2.5 py-0.5 font-ui text-caption font-bold",
          badge === "available" ? "bg-ok-well text-ok" : badge === "sold" ? "bg-ink text-surface" : "bg-sunken text-fg-2")}>{t(`works.g.${badge}` as MessageKey)}</span>}
        </span>
      </Link>
    </li>
  );
}

/** Column names over the list on a laptop (rows line up under them). */
function ColHeads() {
  const { t } = useT();
  const c = "shrink-0 font-ui text-caption font-bold uppercase tracking-wide text-fg-3";
  return (
    <div aria-hidden className="hidden items-center gap-3 pb-1.5 pt-2 lg:flex">
      <span className="w-14 shrink-0" />
      <span className={cn(c, "flex-1")}>{t("works.col.title")}</span>
      <span className={cn(c, "w-[180px]")}>{t("works.col.medium")}</span>
      <span className={cn(c, "w-[170px]")}>{t("works.col.size")}</span>
      <span className={cn(c, "w-[56px]")}>{t("works.col.year")}</span>
      <span className={cn(c, "w-[110px] text-right")}>{t("works.col.price")}</span>
      <span className="w-[140px] shrink-0" />
    </div>
  );
}

/** A work kept off the public page ("Only me" on its work page). */
function OnlyMeMark() {
  const { t } = useT();
  return (
    <span role="img" aria-label={t("aw.only_me")} title={t("aw.only_me")}
      className="absolute left-1 top-1 grid h-6 w-6 place-items-center rounded-pill border-outline border-ink bg-surface text-fg">
      <EyeOff size={13} aria-hidden />
    </span>
  );
}

function Thumb({ src, className }: { src?: string | null; className?: string }) {
  return (
    <span data-thumb="" className={cn("block shrink-0 overflow-hidden bg-sunken", className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
        : <span className="grid h-full w-full place-items-center text-fg-3"><ImageIcon size={18} aria-hidden /></span>}
    </span>
  );
}
