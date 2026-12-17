"use client";
// Home's three small widgets under the Your turn card (handoff AR-HOME).
// Each looks like what it is, so they read at a glance without labels:
//   Places   a wide strip: how many places want art, with their faces.
//   Calendar a date block, like a page torn from a desk calendar.
//   Week     the scan count, a bar per day named under it.
// Plain props only, so the admin widget library can show every state.
import Link from "next/link";
import { MapPin, QrCode } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { asDate, localDay } from "@/lib/dates";

const tile = "am-press flex min-w-0 rounded-card border-hair border-line bg-surface p-4 transition hover:border-ink hover:shadow-hard-1";
const kicker = "font-ui text-caption font-bold uppercase tracking-wide text-fg-3";

export type PlacePin = { name: string; avatar?: string | null };

/** Places that want art near you. */
export function PlacesWidget({ count, places, city, glow, href = "/dashboard/places" }: { count: number; places: PlacePin[]; city?: string; glow?: boolean; href?: string }) {
  const { t, tn } = useT();
  const shown = places.slice(0, 3);
  return (
    <Link href={href} className={cn(tile, "flex-row items-center gap-4")}>
      {count > 0 ? (
        <span className="flex shrink-0 -space-x-2">
          {shown.map(p => <Avatar key={p.name} name={p.name} src={p.avatar ?? undefined} size="md" className="ring-2 ring-surface" />)}
        </span>
      ) : (
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-pill border-hair border-dashed border-line-strong text-fg-3">
          <MapPin size={20} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={kicker}>{t("home.w.places")}{city ? ` · ${city}` : ""}</span>
        <span className="font-ui text-body font-semibold text-fg">{count > 0 ? <span className={glow ? "am-glow" : undefined}>{tn("home.places", count)}</span> : t("home.places_none")}</span>
        <span className="truncate font-ui text-body-sm text-fg-3">
          {count > 0 ? shown.map(p => p.name).join(", ") : t("home.places_none_sub")}
        </span>
      </span>
    </Link>
  );
}

export type NextEvent = { title: string; start_date: string; start_time: string | null; all_day: boolean | null } | null;

/** The next thing in the calendar, as a date block. */
export function CalendarWidget({ next, href = "/dashboard/calendar" }: { next: NextEvent; href?: string }) {
  const { t, tn, locale } = useT();
  const loc = locale === "cs" ? "cs-CZ" : "en-GB";
  const d = next ? asDate(next.start_date) : new Date();
  const days = next ? Math.round((asDate(next.start_date).getTime() - asDate(localDay()).getTime()) / 864e5) : 0;
  const when = days <= 0 ? t("home.w.today") : days === 1 ? t("home.w.tomorrow") : tn("home.w.in", days);
  // start_time is already Prague wall-clock time: show it as it is (was 11:00 vs 10:00 in Calendar).
  const time = next?.start_time && !next.all_day ? next.start_time.slice(0, 5) : null;
  return (
    <Link href={href} className={cn(tile, "flex-col gap-3")}>
      <span className="flex items-start gap-3">
        <span aria-hidden className={cn("flex w-12 shrink-0 flex-col overflow-hidden rounded-control border-outline text-center",
          next ? "border-ink shadow-hard-1" : "border-line-strong border-dashed opacity-60")}>
          <span className={cn("py-0.5 font-ui text-[10px] font-bold uppercase leading-tight tracking-wide", next ? "bg-mango text-on-mango" : "bg-sunken text-fg-3")}>
            {d.toLocaleDateString(loc, { month: "short" }).replace(".", "")}
          </span>
          <span className="bg-surface py-1 font-display text-[26px] font-extrabold leading-none tabular-nums text-fg">{d.getDate()}</span>
        </span>
        <span className="flex min-w-0 flex-col pt-0.5">
          <span className={kicker}>{t("home.w.calendar")}</span>
          <span className="font-ui text-label font-semibold text-fg">{next ? [when, time].filter(Boolean).join(" · ") : t("home.cal_none")}</span>
        </span>
      </span>
      <span className="line-clamp-2 font-ui text-body-sm text-fg-2">{next ? next.title : t("home.cal_none_sub")}</span>
    </Link>
  );
}

/** Weekday of the i-th bar (0 = six days ago, 6 = today), Prague time. */
function dayName(i: number, loc: string, style: "narrow" | "long") {
  return new Date(Date.now() - (6 - i) * 864e5).toLocaleDateString(loc, { weekday: style, timeZone: "Europe/Prague" });
}

/** Scans of your labels this week, with a bar per day, and Buy taps. */
export function WeekWidget({ scans, taps, days, top, hasLabels, glow, href = "/dashboard/labels" }: {
  glow?: boolean; scans: number; taps: number; days?: number[]; top?: string | null; hasLabels: boolean; href?: string;
}) {
  const { t, tn, locale } = useT();
  const loc = locale === "cs" ? "cs-CZ" : "en-GB";
  const bars = days && days.length === 7 ? days : [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(1, ...bars);
  if (!hasLabels) return (
    <Link href={href} className={cn(tile, "flex-col gap-3")}>
      <span className="flex items-start gap-3">
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-control border-hair border-dashed border-line-strong text-fg-3"><QrCode size={22} /></span>
        <span className="flex min-w-0 flex-col pt-0.5">
          <span className={kicker}>{t("home.w.week")}</span>
          <span className="font-ui text-label font-semibold text-fg">{t("home.week_none")}</span>
        </span>
      </span>
      <span className="line-clamp-2 font-ui text-body-sm text-fg-2">{t("home.week_none_sub")}</span>
    </Link>
  );
  return (
    <Link href={href} className={cn(tile, "flex-col gap-3")}>
      <span className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className={kicker}>{t("home.w.week")}</span>
          <span className="font-display text-[34px] font-extrabold leading-none tabular-nums text-fg"><span className={glow ? "am-glow" : undefined}>{scans}</span></span>
          <span className="font-ui text-caption text-fg-3">{tn("home.w.scans", scans)}</span>
        </span>
        {/* A bar per day, each named under it, today last (round 2 testers: a
            chart with no days or axis says nothing). */}
        <span role="img" aria-label={bars.map((n, i) => `${dayName(i, loc, "long")} ${n}`).join(", ")} className="flex gap-[3px]">
          {bars.map((n, i) => (
            <span key={i} className="flex w-[9px] flex-col items-center gap-0.5">
              <span className="flex h-9 w-full items-end"><span className={cn("block w-full", n ? "bg-ink" : "bg-line")} style={{ height: `${n ? Math.max(12, (n / max) * 100) : 6}%` }} /></span>
              <span className={cn("font-ui text-[9px] font-semibold leading-none", i === 6 ? "text-fg" : "text-fg-3")}>{dayName(i, loc, "narrow")}</span>
            </span>
          ))}
        </span>
      </span>
      <span className="truncate font-ui text-body-sm text-fg-2">
        {[taps ? tn("home.w.taps", taps) : null, top ? t("home.week_top", { place: top }) : null].filter(Boolean).join(" · ") || t("home.week_quiet_sub")}
      </span>
    </Link>
  );
}
