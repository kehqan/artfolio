// src/app/dashboard/page.tsx — Home (handoff AR-HOME / VE-HOME / CU-HOME).
// The artist's Home fits one screen: a greeting, the one "your turn" card,
// and three rows (places, calendar, this week). Everything else lives in
// its tab.
"use client";
import { useEffect, useState } from "react";
import { CalendarDays, MapPin, ScanLine } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ListSection, Row, RowIcon, Skeleton } from "@/components/ui";
import { ArtistNextStep, myTurn, useArtistHome } from "@/components/home/ArtistNextStep";
import { useReach } from "@/components/home/reach";
import { useGlow } from "@/components/home/useGlow";
import { VenueHome } from "./home/VenueHome";
import { CuratorHome } from "./home/CuratorHome";
import { isVenueRole } from "@/lib/site";
import { localDay } from "@/lib/dates";
import { formatDay, formatTime, pragueHour } from "@/lib/format";
import { useT } from "@/lib/i18n";

/** Venues and curators get their own Home (home/VenueHome.tsx, home/CuratorHome.tsx); artists get the Atelier. */
export default function DashboardPage() {
  const [venue, setVenue] = useState<boolean | null>(null);
  const [curator, setCurator] = useState(false);
  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { setVenue(false); return; }
      const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
      setCurator(data?.role === "curator");
      setVenue(isVenueRole(data?.role));
    });
  }, []);
  if (venue === null) return <div aria-hidden className="h-[60vh]" />;
  if (curator) return <CuratorHome />;
  return venue ? <VenueHome /> : <ArtistHome />;
}

type NextEvent = { title: string; start_date: string; start_time: string | null; all_day: boolean | null } | null;

function ArtistHome() {
  const { t, tn, locale } = useT();
  const { s, reload } = useArtistHome();
  const reach = useReach(s?.me ?? null);
  const [next, setNext] = useState<NextEvent | undefined>(undefined);

  useEffect(() => {
    if (!s?.me) return;
    createClient().from("calendar_events")
      .select("title,start_date,start_time,all_day")
      .eq("user_id", s.me).gte("start_date", localDay())
      .order("start_date", { ascending: true }).limit(1)
      .then(({ data }) => setNext(((data || [])[0] as NextEvent) ?? null));
  }, [s?.me]);

  const hour = pragueHour();
  const hello = hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening";
  const need = s ? myTurn(s).count : 0;
  const icon = (I: typeof MapPin) => <RowIcon tone="mango"><I size={18} aria-hidden /></RowIcon>;

  // Places row
  const near = s?.near ?? [];
  const newest = near[0];
  const placesRow = near.length
    ? { title: tn("home.places", near.length), sub: t("home.places_newest", { name: [newest?.poster?.full_name, newest?.where].filter(Boolean).join(", ") }) }
    : { title: t("home.places_none"), sub: t("home.places_none_sub") };

  // Calendar row
  const calRow = next
    ? { title: `${formatDay(next.start_date, locale)}${next.start_time && !next.all_day ? ` ${formatTime(`${next.start_date}T${next.start_time}`, locale)}` : ""} · ${next.title}`, sub: t("home.cal_next") }
    : { title: t("home.cal_none"), sub: t("home.cal_none_sub") };

  // This week row
  const weekRow = !reach ? null
    : reach.labels === 0 && reach.links === 0 ? { title: t("home.week_none"), sub: t("home.week_none_sub"), href: "/dashboard/labels" }
    : reach.scans7 + reach.taps7 === 0 ? { title: t("home.week_quiet"), sub: t("home.week_quiet_sub"), href: "/dashboard/labels" }
    : { title: t("home.week", { scans: reach.scans7, taps: reach.taps7 }), sub: reach.top7 ? t("home.week_top", { place: reach.top7 }) : t("home.week_quiet"), href: "/dashboard/labels" };

  const glowPlaces = useGlow("places", s ? near.length : null);
  const glowWeek = useGlow("week", reach ? reach.scans7 + reach.taps7 : null);
  const glowNeed = useGlow("need", s ? need : null);
  const lit = (on: boolean, text: string) => (on ? <span className="am-glow">{text}</span> : text);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1 pt-2">
        {s ? (
          <h1 className="font-display text-display leading-none text-fg">{t(hello, { name: s.name || "👋" }).replace(", 👋.", ".")}</h1>
        ) : <Skeleton className="h-12 w-3/4" />}
        <p className="font-ui text-body text-fg-2">{s ? (need ? lit(glowNeed, tn("home.need", need)) : t("home.need_none")) : "\u00a0"}</p>
      </header>

      <ArtistNextStep s={s} reload={reload} />

      <ListSection>
        {s ? <Row lead={icon(MapPin)} title={lit(glowPlaces && near.length > 0, placesRow.title)} sub={placesRow.sub} href="/dashboard/places" />
          : <li className="p-4"><Skeleton className="h-10 w-full" /></li>}
        {next !== undefined ? <Row lead={icon(CalendarDays)} title={calRow.title} sub={calRow.sub} href="/dashboard/calendar" />
          : <li className="p-4"><Skeleton className="h-10 w-full" /></li>}
        {weekRow ? <Row lead={icon(ScanLine)} title={lit(glowWeek, weekRow.title)} sub={weekRow.sub} href={weekRow.href} />
          : <li className="p-4"><Skeleton className="h-10 w-full" /></li>}
      </ListSection>
    </div>
  );
}
