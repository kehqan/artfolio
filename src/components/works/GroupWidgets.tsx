"use client";
// Works: each group is its own widget, shaped like what it is, so the page
// reads at a glance (Kasra 2026-12-11, canvas "Works page widgets").
//   Faces   the folded group (render inside the group's toggle button, so no
//           links or buttons in them).
//   Tiles   one mini widget per work when a group opens: the one thing that
//           matters in that group (missing details, price, place, clock...).
// Plain props only, so /admin/widgets can show every state.
import Link from "next/link";
import { Archive, Check, ChevronRight, ImageIcon, QrCode } from "lucide-react";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

/** Each group's card look (Works and the widget library). */
export const SHELL: Record<"needs" | "available" | "wall" | "reserved" | "sold" | "studio" | "archived", string> = {
  needs: "bg-mango-soft border-outline border-ink shadow-hard-1",
  reserved: "bg-surface border-outline border-ink",
  available: "bg-surface border-hair border-line",
  wall: "bg-surface border-hair border-line",
  sold: "bg-ink text-on-inverse",
  studio: "bg-page border-2 border-dashed border-line-strong",
  archived: "bg-sunken",
};

const kicker = "font-ui text-caption font-bold uppercase tracking-wide";

export function Pic({ src, className }: { src?: string | null; className?: string }) {
  return (
    <span data-thumb="" className={cn("block shrink-0 overflow-hidden border-hair border-line bg-sunken", className)}>
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        : <span className="grid h-full w-full place-items-center text-fg-3"><ImageIcon size={16} aria-hidden /></span>}
    </span>
  );
}

// ── Needs one detail: a mini checklist ──────────────────────────────

export type CheckKey = "photo" | "size" | "price" | "title" | "medium" | "year" | "story";
export const MUST: CheckKey[] = ["photo", "size", "price"];
export const NICE: CheckKey[] = ["title", "medium", "year", "story"];
/** Edit page row each check opens (photo = the photo strip). */
const PANE: Record<CheckKey, string> = { photo: "photos", size: "size", price: "price", title: "title", medium: "medium", year: "year", story: "story" };
/** What a work has, per check: the value to show, or null when it's missing. */
export type Checks = Record<CheckKey, string | null>;

export const editHref = (id: string, k: CheckKey) => `/dashboard/artworks/${id}/edit?pane=${PANE[k]}&from=works`;

/** Folded: how many works, and what they miss, counted by detail. */
export function NeedsFace({ n, miss, pics }: { n: number; miss: Partial<Record<CheckKey, number>>; pics: (string | null)[] }) {
  const { t, tn } = useT();
  const parts = MUST.filter(k => miss[k]).map(k => tn(`works.w.miss_${k}` as "works.w.miss_photo", miss[k] || 0));
  return (
    <span className="flex flex-col gap-3">
      <span className={cn(kicker, "text-fg-2")}>{t("works.g.needs")} · {n}</span>
      <span className="flex items-center gap-3">
        <span aria-hidden className="relative flex shrink-0">
          {pics.slice(0, 3).map((p, i) => <Pic key={i} src={p} className={cn("h-[54px] w-11 rounded-chip ring-2 ring-surface", i > 0 && "-ml-[18px]")} />)}
          {n > 3 && <span className="absolute -bottom-1.5 -right-1.5 rounded-pill bg-ink px-1.5 font-ui text-caption font-bold text-on-inverse">+{n - 3}</span>}
        </span>
        <span className="font-display text-h2 leading-none text-fg">{tn("works.w.needs_head", n)}</span>
      </span>
      {parts.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {parts.map(p => <span key={p} className="rounded-pill bg-surface px-2.5 py-1 font-ui text-label font-bold text-fg">{p}</span>)}
        </span>
      )}
    </span>
  );
}

function CheckLine({ id, k, value, blocking, compact }: { id: string; k: CheckKey; value: string | null; blocking?: boolean; compact?: boolean }) {
  const { t } = useT();
  const done = value != null;
  return (
    <Link href={editHref(id, k)}
      className={cn("am-press flex h-11 min-w-0 items-center gap-2 rounded-control px-2.5 font-ui text-label",
        done ? "border-hair border-line bg-surface" : blocking ? "border-outline border-ink bg-mango" : "border-outline border-dashed border-ink bg-surface")}>
      {done
        ? <span aria-hidden className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-pill bg-ok-well text-ok"><Check size={13} strokeWidth={3.5} /></span>
        : <span aria-hidden className={cn("mx-0.5 h-[18px] w-[18px] shrink-0 rounded-pill border-2 border-ink", !blocking && "border-dashed")} />}
      <span className="font-bold text-fg">{t(`works.c.${k}` as "works.c.photo")}</span>
      {!compact || done ? (
        <span className={cn("min-w-0 flex-1 truncate text-right", done ? "text-fg-2" : "font-bold text-fg")}>
          {done ? value : t("works.c.add")}
        </span>
      ) : <span className="flex-1 text-right font-bold text-fg">{t("works.c.add")}</span>}
    </Link>
  );
}

/** One work: what's there and what's not. Every line opens that detail. */
export function ChecklistCard({ id, title, img, checks }: { id: string; title: string; img?: string | null; checks: Checks }) {
  const { t, tn } = useT();
  const blocking = MUST.filter(k => checks[k] == null);
  return (
    <div className="flex flex-col gap-2.5 rounded-card border-outline border-ink bg-mango-soft p-3.5">
      <Link href={`/dashboard/artworks/${id}`} className="flex items-center gap-3">
        <Pic src={img} className="h-[60px] w-12 rounded-control" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-ui text-body font-bold text-fg">{title}</span>
          <span className="font-ui text-body-sm text-fg-2">{blocking.length ? tn("works.c.blocks", blocking.length) : t("works.c.ready")}</span>
        </span>
      </Link>
      <span className={cn(kicker, "text-fg-2")}>{t("works.c.must")}</span>
      <div className="flex flex-col gap-1.5">
        {MUST.map(k => <CheckLine key={k} id={id} k={k} value={checks[k]} blocking />)}
      </div>
      <span className={cn(kicker, "mt-0.5 text-fg-2")}>{t("works.c.nice")}</span>
      <div className="grid grid-cols-2 gap-1.5">
        {NICE.map(k => <CheckLine key={k} id={id} k={k} value={checks[k]} compact />)}
      </div>
    </div>
  );
}

function Dot({ state }: { state: "done" | "block" | "opt" }) {
  return <i aria-hidden className={cn("block h-2.5 w-2.5 rounded-pill",
    state === "done" ? "bg-ok" : state === "block" ? "border-2 border-ink bg-mango" : "border-[1.5px] border-dashed border-fg-3")} />;
}

/** Many works: each one folds to seven dots, always in the same order. */
export function DotRow({ title, img, checks, open, onToggle }: { title: string; img?: string | null; checks: Checks; open?: boolean; onToggle?: () => void }) {
  const { t } = useT();
  const miss = MUST.filter(k => checks[k] == null).map(k => t(`works.c.${k}` as "works.c.photo").toLowerCase()).join(", ");
  return (
    <button type="button" onClick={onToggle} aria-expanded={open}
      className="am-press flex w-full items-center gap-2.5 rounded-control bg-surface p-2 text-left">
      <Pic src={img} className="h-[46px] w-[38px] rounded-chip" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-ui text-label font-bold text-fg">{title}</span>
        <span className="flex items-center gap-1">
          {[...MUST, ...NICE].map(k => <Dot key={k} state={checks[k] != null ? "done" : MUST.includes(k) ? "block" : "opt"} />)}
          {miss && <span className="ml-1 truncate font-ui text-caption text-fg-2">{miss}</span>}
        </span>
      </span>
      <ChevronRight size={18} aria-hidden className={cn("shrink-0 text-fg transition-transform duration-200", open && "rotate-90")} />
    </button>
  );
}

export function DotKey() {
  const { t } = useT();
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 font-ui text-caption text-fg-2">
      <span className="flex items-center gap-1.5"><Dot state="done" />{t("works.c.k_done")}</span>
      <span className="flex items-center gap-1.5"><Dot state="block" />{t("works.c.k_block")}</span>
      <span className="flex items-center gap-1.5"><Dot state="opt" />{t("works.c.k_opt")}</span>
    </p>
  );
}

// ── Reserved: a ticket with the hold's clock ────────────────────────

export function HoldRing({ hours, size = 58, className }: { hours: number | null; size?: number; className?: string }) {
  const { t } = useT();
  const h = hours == null ? null : Math.max(0, Math.round(hours));
  const r = 23, c = 2 * Math.PI * r, part = h == null ? 0 : Math.min(1, h / 48);
  return (
    <svg width={size} height={size} viewBox="0 0 58 58" role="img" aria-label={h == null ? t("works.w.paid") : t("works.w.left_aria", { h })} className={cn("shrink-0", className)}>
      <circle cx="29" cy="29" r={r} fill="var(--color-surface)" stroke="var(--color-sunken)" strokeWidth="6" />
      {h != null && <circle cx="29" cy="29" r={r} fill="none" stroke="var(--color-mango)" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 29 29)" />}
      {h != null
        ? <><text x="29" y="30" textAnchor="middle" className="font-display" fontWeight="800" fontSize="19" fill="var(--color-fg)">{h}h</text>
          <text x="29" y="41" textAnchor="middle" fontSize="8" fill="var(--color-fg-2)">{t("works.w.left")}</text></>
        : <path d="m20 29 6 6 12-13" fill="none" stroke="var(--color-ok)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export type Hold = { id: string; title: string; img: string | null; price: string | null; hours: number | null; claimed: boolean };

export function ReservedFace({ holds }: { holds: Hold[] }) {
  const { t } = useT();
  const h = holds[0];
  if (!h) return null;
  return (
    <span className="relative flex flex-col">
      <span className="flex items-center gap-3 pb-3.5">
        <Pic src={h.img} className="h-[68px] w-14 rounded-control" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn(kicker, "text-fg-3")}>{t("works.g.reserved")} · {holds.length}</span>
          <span className="truncate font-ui text-body font-bold text-fg">{h.title}</span>
          <span className="truncate font-ui text-body-sm text-fg-2">{[h.price, t("works.g.reserved_sub").toLowerCase()].filter(Boolean).join(" · ")}</span>
        </span>
        <HoldRing hours={h.claimed ? null : h.hours} className="mr-5" />
      </span>
      <span aria-hidden className="border-t-2 border-dashed border-line-strong" />
      <span className="flex items-center justify-between gap-2 pt-2.5 font-ui text-body-sm">
        <span className="text-fg-2">{h.claimed ? t("works.w.says_paid") : t("works.w.waiting_pay")}</span>
        <span className="font-bold text-fg underline decoration-mango decoration-2 underline-offset-4">{t("works.w.in_sales")}</span>
      </span>
    </span>
  );
}

/** Ticket notches on the card's edges (the card itself draws the border). */
export function Notches() {
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute -left-[9px] top-[94px] h-4 w-4 rounded-pill border-outline border-ink bg-page [clip-path:inset(0_0_0_50%)]" />
      <span aria-hidden className="pointer-events-none absolute -right-[9px] top-[94px] h-4 w-4 rounded-pill border-outline border-ink bg-page [clip-path:inset(0_50%_0_0)]" />
    </>
  );
}

// ── Available: a shelf ──────────────────────────────────────────────

export type ShelfPic = { src: string | null; w?: number | null; h?: number | null };

export function ShelfFace({ n, total, min, max, pics }: { n: number; total: string | null; min: string | null; max: string | null; pics: ShelfPic[] }) {
  const { t } = useT();
  return (
    <span className="flex flex-col gap-2.5">
      <span className="flex items-baseline justify-between gap-2 pr-6">
        <span className={cn(kicker, "text-fg-3")}>{t("works.g.available_sub")} · {n}</span>
        <span className="font-ui text-caption font-bold text-ok">● {t("works.w.all_set")}</span>
      </span>
      {total && <span className="flex items-baseline gap-2"><span className="font-display text-[36px] font-extrabold leading-none text-fg">{total}</span><span className="font-ui text-body-sm text-fg-2">{t("works.w.on_offer")}</span></span>}
      <span aria-hidden className="flex h-24 items-end gap-2.5 overflow-hidden border-b-[3px] border-ink px-2 pt-1.5">
        {pics.slice(0, 5).map((p, i) => {
          const r = p.w && p.h ? p.w / p.h : 0.8;
          const hh = Math.round(Math.max(52, Math.min(84, 66 / Math.sqrt(r))));
          return <span key={i} style={{ height: hh, width: Math.round(hh * Math.max(0.6, Math.min(1.5, r))) }} className="block shrink-0"><Pic src={p.src} className="h-full w-full rounded-chip shadow-[2px_2px_0_rgba(17,17,16,.15)]" /></span>;
        })}
      </span>
      {min && max && min !== max && <span className="flex justify-between px-1.5 font-ui text-caption text-fg-3"><span>{t("works.w.from", { p: min })}</span><span>{t("works.w.up_to", { p: max })}</span></span>}
    </span>
  );
}

// ── On a wall ───────────────────────────────────────────────────────

export function WallFace({ n, place, places, scans, pics }: { n: number; place: string; places: number; scans: number | null; pics: (string | null)[] }) {
  const { t, tn } = useT();
  const lift = ["-mt-2", "-mt-3.5", "-mt-1.5"];
  return (
    <span className="flex flex-col gap-2">
      <span className={cn(kicker, "text-fg-3")}>{t("works.g.wall")} · {n}</span>
      <span aria-hidden className="relative flex h-[74px] items-center justify-center gap-2.5 rounded-control bg-[#F4EEDF]">
        {pics.slice(0, 3).map((p, i) => <Pic key={i} src={p} className={cn("h-[34px] w-7 rounded-[3px] border-2 border-ink", lift[i])} />)}
        <span className="absolute inset-x-2 bottom-2.5 h-0.5 bg-line-strong" />
      </span>
      <span className="truncate font-ui text-body font-bold text-fg">{place}{places > 1 ? ` +${places - 1}` : ""}</span>
      {scans != null && <span className="font-ui text-body-sm text-fg-2"><b className="font-display text-[22px] font-extrabold text-fg">{scans}</b> {tn("works.w.scans_week", scans).replace(/^\d+\s*/, "")}</span>}
    </span>
  );
}

// ── Sold: the year in Kč, a bar per month ───────────────────────────

export function SoldFace({ n, sum, months, last }: { n: number; sum: string | null; months: number[]; last: string | null }) {
  const { t, locale } = useT();
  const max = Math.max(1, ...months);
  const now = new Date().getMonth();
  return (
    <span className="flex flex-col gap-2">
      <span className={cn(kicker, "text-line-strong")}>{t("works.g.sold")} · {n}</span>
      {sum ? <span className="font-display text-[30px] font-extrabold leading-none text-mango">{sum}</span> : <span className="font-display text-h3 leading-none text-on-inverse">{t("works.w.none_year")}</span>}
      {sum && <span className="font-ui text-body-sm text-line">{t("works.w.this_year")}</span>}
      <span role="img" aria-label={t("works.w.months_aria")} className="flex h-10 items-end gap-1">
        {months.map((m, i) => <i key={i} className={cn("block flex-1 rounded-[2px]", m ? "bg-mango" : "bg-fg-2", i > now && "opacity-40")}
          style={{ height: m ? Math.max(8, Math.round((m / max) * 40)) : 4 }} title={new Date(2026, i, 1).toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { month: "short" })} />)}
      </span>
      {last && <span className="truncate font-ui text-caption text-line-strong">{last}</span>}
    </span>
  );
}

// ── In the studio: Idea → Working → Ready ───────────────────────────

export function StudioFace({ ideas, working, pics }: { ideas: number; working: number; pics: (string | null)[] }) {
  const { t } = useT();
  const dash = <span aria-hidden className="mb-6 h-0.5 flex-1 bg-[repeating-linear-gradient(90deg,var(--color-fg-3)_0_6px,transparent_6px_11px)]" />;
  return (
    <span className="flex flex-col gap-3">
      <span className={cn(kicker, "text-fg-3")}>{t("works.g.studio")} · {ideas + working}</span>
      <span className="flex items-center">
        <span className="flex w-[84px] flex-col items-center gap-1.5">
          <span aria-hidden className="grid h-[52px] w-11 place-items-center rounded-chip border-2 border-dashed border-fg-3 font-display text-[22px] font-extrabold text-fg-3">?</span>
          <span className="font-ui text-caption font-bold text-fg">{t("works.w.idea")} · {ideas}</span>
        </span>
        {dash}
        <span className="flex w-24 flex-col items-center gap-1.5">
          <span aria-hidden className="flex gap-1">
            {(pics.length ? pics.slice(0, 2) : [null]).map((p, i) => <Pic key={i} src={p} className="h-[52px] w-[38px] rounded-chip border-2 border-dashed !border-fg-3 opacity-75" />)}
          </span>
          <span className="font-ui text-caption font-bold text-fg">{t("works.w.working")} · {working}</span>
        </span>
        {dash}
        <span className="flex w-[70px] flex-col items-center gap-1.5">
          <span aria-hidden className="grid h-[52px] w-11 place-items-center rounded-chip border-2 border-ok bg-ok-well text-ok"><Check size={20} strokeWidth={3} /></span>
          <span className="font-ui text-caption font-bold text-fg">{t("works.w.ready")}</span>
        </span>
      </span>
    </span>
  );
}

// ── Archived: one quiet line ────────────────────────────────────────

export function ArchivedFace({ n, pics }: { n: number; pics: (string | null)[] }) {
  const { t } = useT();
  return (
    <span className="flex items-center gap-3">
      <Archive size={20} aria-hidden className="shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1 font-ui text-body"><b className="text-fg">{t("works.g.archived")}</b> <span className="text-fg-3">{n} · {t("works.g.archived_sub").toLowerCase()}</span></span>
      <span aria-hidden className="flex">
        {pics.slice(0, 2).map((p, i) => <Pic key={i} src={p} className={cn("h-[26px] w-[22px] rounded-[4px] opacity-60 grayscale", i > 0 && "-ml-2")} />)}
      </span>
    </span>
  );
}

// ── Tile extras (what each mini widget adds to a work's picture) ────

export function PriceTag({ price }: { price: string }) {
  return <span className="absolute -right-1.5 top-2.5 rotate-3 rounded-chip border-2 border-ink bg-mango px-1.5 py-0.5 font-ui text-caption font-bold text-on-mango">{price}</span>;
}
export function ScanBadge({ n }: { n: number }) {
  return <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-pill bg-surface px-2 py-0.5 font-ui text-caption font-bold text-fg"><QrCode size={12} aria-hidden />{n}</span>;
}
export function SoldStamp() {
  const { t } = useT();
  return <span className="absolute left-1.5 top-2 -rotate-6 rounded-[4px] bg-mango px-2 font-display text-[16px] font-extrabold uppercase tracking-wider text-on-mango">{t("works.w.stamp")}</span>;
}
export function CertChip({ number }: { number: string }) {
  return <span className="inline-flex w-fit items-center gap-1 rounded-pill border-[1.5px] border-ink px-2 py-px font-ui text-[11px] font-bold text-fg"><Check size={11} strokeWidth={3} aria-hidden />{number}</span>;
}
export function StageChip({ idea }: { idea: boolean }) {
  const { t } = useT();
  return <span className={cn("w-fit rounded-pill px-2 py-px font-ui text-[11px] font-bold",
    idea ? "border-[1.5px] border-dashed border-fg-3 text-fg-2" : "bg-ink text-on-inverse")}>{t(idea ? "works.w.idea" : "works.w.working")}</span>;
}
