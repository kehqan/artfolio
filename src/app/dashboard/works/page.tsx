"use client";
// Works (handoff AR-WORKS, I1-I3): Works IS the inventory. One page of
// folding groups (Needs one detail, Available, On a wall, Reserved, Sold,
// In the studio, Archived) with status worked out from deals and sales.
// Grid | List only changes how a group shows; search is plain words
// ("blue", "2025", "Mlýnek", "under 12 500").
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { growTo } from "@/lib/grow";
import { useRouter } from "next/navigation";
import { Archive, BadgeCheck, Check, ChevronRight, Download, ImageIcon, LayoutGrid, List as ListIcon, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ButtonLink, NeverEmpty, SearchField, Segmented, Skeleton, cn } from "@/components/ui";
import { formatPrice } from "@/lib/artwork-stage";
import { formatKc } from "@/lib/format";
import { wallReady, type PlaceArtwork } from "@/lib/places";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useKept, useRefresh } from "@/lib/kept";

type Work = PlaceArtwork & { year?: number | null; created_at: string; updated_at?: string | null };
type GroupKey = "needs" | "available" | "wall" | "reserved" | "sold" | "studio" | "archived";
type View = "grid" | "list";

const ORDER: GroupKey[] = ["needs", "available", "wall", "reserved", "sold", "studio", "archived"];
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

const sizeOf = (w: Work) => (w.width_cm && w.height_cm ? `${w.width_cm} × ${w.height_cm}` : null);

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
  const { t, tn } = useT();
  // Kept across tab switches (lib/kept): Works opens with what was there.
  const [works, setWorks] = useKept<Work[] | null>("works:list", null);
  const [wallPairs, setWallPairs] = useKept<[string, string][]>("works:wall", []);
  const onWall = useMemo(() => new Map(wallPairs), [wallPairs]);
  const [soldYear, setSoldYear] = useKept<number>("works:soldYear", 0);
  const [view, setView] = useState<View>("grid");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState("");
  // Long-press picks works (I5): ticks appear, a dark bar rises with actions.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const { later } = useJourney();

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
      sb.from("artworks").select("id,title,images,medium,year,width_cm,height_cm,depth_cm,price,currency,status,wall_terms,user_id,created_at,updated_at").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("deals").select("artwork_ids,venue_id,status").eq("artist_id", user.id).eq("status", "signed"),
      sb.from("sales").select("sale_price,currency,status,sale_date").eq("user_id", user.id).ilike("status", "completed").gte("sale_date", yearStart),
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
    setSoldYear((sales || []).filter((s: any) => !s.currency || String(s.currency).toUpperCase() === "CZK").reduce((n: number, s: any) => n + (Number(s.sale_price) || 0), 0));
    setWorks((ws || []) as Work[]);
  }, [setWallPairs, setSoldYear, setWorks]);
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
      const hay = [w.title, w.medium, w.year, onWall.get(w.id), t(`works.g.${groupOf(w, onWall)}` as MessageKey)].filter(Boolean).join(" ").toLowerCase();
      return parsed.words.every(word => hay.includes(word));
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

  function sub(k: GroupKey, list: Work[]): string {
    if (k === "wall") {
      const per: Record<string, number> = {};
      list.forEach(w => { const p = onWall.get(w.id) || "—"; per[p] = (per[p] || 0) + 1; });
      return Object.entries(per).map(([p, n]) => `${p} ${n}`).join(" · ");
    }
    if (k === "reserved" && list[0]) return list.length === 1 ? (list[0].title || t("works.untitled")) : list.slice(0, 2).map(w => w.title).join(", ");
    if (k === "sold") {
      const bits = [soldYear > 0 ? t("works.g.sold_year", { sum: formatKc(soldYear) || "" }) : null, list[0] ? t("works.g.sold_last", { title: list[0].title || t("works.untitled") }) : null];
      return bits.filter(Boolean).join(" · ");
    }
    return t(`works.g.${k}_sub` as MessageKey);
  }

  const available = groups.available.length;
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
    setWorks(ws => (ws || []).map(w => (picked.has(w.id) ? { ...w, status } : w)));
    setPicked(null);
    later({
      title: t(status === "archived" ? "works.bulk.archived" : "works.bulk.sold", { n: ids.length }),
      commit: async () => { await createClient().from("artworks").update({ status }).in("id", ids); },
      undo: () => setWorks(ws => (ws || []).map(w => (before.has(w.id) ? { ...w, status: before.get(w.id) as string } : w))),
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
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-5">
      <header className="flex items-start justify-between gap-3 pt-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-display leading-none text-fg">{t("works.title")}</h1>
          <p className="font-ui text-body text-fg-2">
            {works ? [tn("works.count", total), available ? t("works.available_n", { n: available }) : null].filter(Boolean).join(" · ") : " "}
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
          ) : (
            <div className="am-stagger flex flex-col gap-3">
              {ORDER.filter(k => groups[k].length).map(k => (
                <Group key={k} k={k} list={groups[k]} sub={sub(k, groups[k])} open={!!open[k] || (pick.on && groups[k].some(w => pick.has(w.id)))} onToggle={() => toggle(k)} view={view} pick={pick} />
              ))}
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
function usePress(id: string, pick: Pick) {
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

function GridItem({ w, pick }: { w: Work; pick: Pick }) {
  const { t } = useT();
  const press = usePress(w.id, pick);
  const on = pick.has(w.id);
  return (
    <li>
      <Link href={`/dashboard/artworks/${w.id}`} {...press} aria-pressed={pick.on ? on : undefined}
        className={cn("am-press group flex select-none flex-col gap-1.5 transition-transform duration-fast [-webkit-touch-callout:none]", on && "scale-[1.02]")}>
        <span className="relative block">
          <Thumb src={w.images?.[0]} className={cn("aspect-[4/5] w-full rounded-control transition-shadow duration-fast", on && "border-outline border-ink shadow-hard-2")} />
          {pick.on && <Tick on={on} />}
        </span>
        <span className="truncate font-ui text-label font-semibold text-fg">{w.title || t("works.untitled")}</span>
      </Link>
    </li>
  );
}

function Group({ k, list, sub, open, onToggle, view, pick }: { k: GroupKey; list: Work[]; sub: string; open: boolean; onToggle: () => void; view: View; pick: Pick }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, view === "grid" ? 6 : 6);
  return (
    <section className={cn("overflow-hidden rounded-card bg-surface transition-[border-color,box-shadow] duration-fast",
      open ? "border-outline border-ink shadow-hard-1" : "border-hair border-line")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="am-press flex w-full items-center gap-3 px-4 py-4 text-left sm:px-5">
        <ChevronRight size={20} aria-hidden className={cn("shrink-0 text-fg transition-transform duration-200", open && "rotate-90")} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-ui text-h3 font-bold text-fg">{t(`works.g.${k}` as MessageKey)} <span className="font-semibold text-fg-3">{list.length}</span></span>
          {sub && <span className="font-ui text-body-sm text-fg-3">{sub}</span>}
        </span>
        {!open && <Stack list={list} />}
      </button>
      {/* Folds open and shut (200 ms) instead of popping. */}
      <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
        aria-hidden={!open} {...(!open ? ({ inert: "" } as object) : {})}>
        <div className="min-h-0 overflow-hidden">
        <div className={cn("px-4 pb-4 transition-opacity duration-200 sm:px-5", open ? "opacity-100" : "opacity-0")}>
          {k === "needs" ? (
            <ul className="flex flex-col gap-3">
              {list.map(w => <NeedsRow key={w.id} w={w} />)}
            </ul>
          ) : view === "grid" ? (
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
              {shown.map(w => <GridItem key={w.id} w={w} pick={pick} />)}
            </ul>
          ) : (
            <ul className="flex flex-col border-t-hair border-line">
              {shown.map(w => <WorkRow key={w.id} w={w} pick={pick} />)}
            </ul>
          )}
          {k !== "needs" && list.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} className="am-press mt-3 font-ui text-control font-bold text-fg">{t("common.show_all", { n: list.length })}</button>
          )}
        </div>
        </div>
      </div>
    </section>
  );
}

function NeedsRow({ w }: { w: Work }) {
  const { t } = useT();
  const what = [!w.images?.length && t("next.missing_photo"), !(w.width_cm && w.height_cm) && t("next.missing_size"), w.wall_terms !== "loan" && w.price == null && t("next.missing_price")].filter(Boolean)[0] as string;
  return (
    <li className="flex items-center gap-3">
      <Link href={`/dashboard/artworks/${w.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Thumb src={w.images?.[0]} className="h-14 w-14 rounded-control" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-ui text-body font-semibold text-fg">{w.title || t("works.untitled")}</span>
          <span className="font-ui text-body-sm text-fg-3">{t("works.fix_sub", { what: what || "" })}</span>
        </span>
      </Link>
      <ButtonLink href={`/dashboard/artworks/new?finish=${w.id}`} variant="secondary" className="am-press shrink-0 shadow-hard-1">{t("works.fix")}</ButtonLink>
    </li>
  );
}

function WorkRow({ w, badge, pick }: { w: Work; badge?: GroupKey; pick: Pick }) {
  const { t } = useT();
  const press = usePress(w.id, pick);
  const on = pick.has(w.id);
  const line = [formatPrice(w.price, w.currency), sizeOf(w), w.year].filter(Boolean).join(" · ");
  return (
    <li className="border-b-hair border-line">
      <Link href={`/dashboard/artworks/${w.id}`} {...press} aria-pressed={pick.on ? on : undefined}
        className={cn("am-press flex select-none items-center gap-3 py-3 [-webkit-touch-callout:none]", on && "bg-mango-soft")}>
        <span className="relative shrink-0">
          <Thumb src={w.images?.[0]} className="h-14 w-14 rounded-control" />
          {pick.on && <Tick on={on} />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-ui text-body font-semibold text-fg">{w.title || t("works.untitled")}</span>
          {line && <span className="truncate font-ui text-body-sm text-fg-3">{line}</span>}
        </span>
        {badge && <span className={cn("shrink-0 rounded-pill px-2.5 py-0.5 font-ui text-caption font-bold",
          badge === "available" ? "bg-ok-well text-ok" : badge === "sold" ? "bg-ink text-surface" : "bg-sunken text-fg-2")}>{t(`works.g.${badge}` as MessageKey)}</span>}
      </Link>
    </li>
  );
}

function Stack({ list }: { list: Work[] }) {
  const pics = list.slice(0, 3);
  return (
    <span aria-hidden className="flex shrink-0 -space-x-3">
      {pics.map(w => <Thumb key={w.id} src={w.images?.[0]} className="h-12 w-11 rounded-chip ring-2 ring-surface" />)}
    </span>
  );
}

function Thumb({ src, className }: { src?: string | null; className?: string }) {
  return (
    <span data-thumb="" className={cn("block shrink-0 overflow-hidden border-hair border-line bg-sunken", className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <span className="grid h-full w-full place-items-center text-fg-3"><ImageIcon size={18} aria-hidden /></span>}
    </span>
  );
}
