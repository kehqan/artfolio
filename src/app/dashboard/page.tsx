// src/app/dashboard/page.tsx — Home (handoff AR-HOME / VE-HOME / CU-HOME).
// The artist's Home fits one screen: a greeting, the one "your turn" card,
// and three small widgets (places, calendar, this week). Everything else lives in
// its tab.
"use client";
import { useKept, useRefresh } from "@/lib/kept";
import { useMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/client";
import { Skeleton } from "@/components/ui";
import { CalendarWidget, PlacesWidget, WeekWidget, type NextEvent } from "@/components/home/HomeWidgets";
import { ArtistNextStep, todoCount, useArtistHome } from "@/components/home/ArtistNextStep";
import { useReach } from "@/components/home/reach";
import { useGlow } from "@/components/home/useGlow";
import { TidySheet, TidyWidget, useTidy } from "@/components/home/Tidy";
import { useSheet } from "@/components/ui/Sheet";
import { VenueHome } from "./home/VenueHome";
import { CuratorHome } from "./home/CuratorHome";
import { isVenueRole } from "@/lib/site";
import { localDay } from "@/lib/dates";
import { greetLine } from "@/lib/czech";
import { pragueHour } from "@/lib/format";
import { useT } from "@/lib/i18n";

/** Venues and curators get their own Home (home/VenueHome.tsx, home/CuratorHome.tsx); artists get the Atelier. */
export default function DashboardPage() {
  // The role is kept for the visit (lib/me), so coming back to Home is instant.
  const me = useMe();
  if (me === undefined) return <div aria-hidden className="h-[60vh]" />;
  if (me?.role === "curator") return <CuratorHome />;
  return isVenueRole(me?.role) ? <VenueHome /> : <ArtistHome />;
}


function ArtistHome() {
  const { t, tn, locale } = useT();
  const { s, reload } = useArtistHome();
  const reach = useReach(s?.me ?? null);
  // Your week in one minute: the only upkeep left (components/home/Tidy.tsx).
  const [tidy, setTidy] = useTidy(s?.me ?? null);
  const tidySheet = useSheet("tidy");
  const [next, setNext] = useKept<NextEvent | undefined>("home:next", undefined);

  useRefresh("home:next", async () => {
    if (!s?.me) return;
    const { data } = await createClient().from("calendar_events")
      .select("title,start_date,start_time,all_day")
      .eq("user_id", s.me).gte("start_date", localDay())
      .order("start_date", { ascending: true }).limit(1);
    setNext(((data || [])[0] as NextEvent) ?? null);
  }, { ready: !!s?.me });

  const hour = pragueHour();
  const need = s ? todoCount(s) : 0;

  const near = s?.near ?? [];
  // Same pins and number as the Places tab's "Open for you".
  const openPins = [...near.map(i => ({ name: i.poster?.full_name || i.where || "", avatar: i.poster?.avatar_url })), ...(s?.opened ?? [])].filter(p => p.name);
  const openN = near.length + (s?.opened?.length ?? 0);
  const glowPlaces = useGlow("places", s ? (s.near.length + (s.opened?.length ?? 0)) : null);
  const glowWeek = useGlow("week", reach ? reach.scans7 + reach.taps7 : null);
  const glowNeed = useGlow("need", s ? need : null);
  const lit = (on: boolean, text: string) => (on ? <span className="am-glow">{text}</span> : text);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 lg:max-w-[1040px]">
      <header className="flex flex-col gap-1 pt-2">
        {s ? (
          <h1 className="font-display text-display leading-none text-fg">{greetLine(t, locale, hour, s.name)}</h1>
        ) : <Skeleton className="h-12 w-3/4" />}
        <p className="font-ui text-body text-fg-2">{s ? (need ? lit(glowNeed, tn("home.need", need)) : t("home.need_none")) : "\u00a0"}</p>
      </header>

      {/* On a laptop: to-dos on the left, the three widgets in a column on
          the right (round 2 testers: "a stretched phone"). */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
      <ArtistNextStep s={s} reload={reload} />

      {/* Three small widgets, each shaped like what it is. */}
      <div className="am-stagger flex flex-col gap-3">
        {!!tidy?.length && <TidyWidget n={tidy.length} images={tidy.map(c => c.image).filter(Boolean) as string[]} onOpen={tidySheet.show} />}
        {s ? <PlacesWidget glow={glowPlaces && openN > 0} count={openN} places={openPins} href={openN > 0 ? "/dashboard/places?tab=open" : "/dashboard/places"} />
          : <Skeleton className="h-[84px] w-full rounded-card" />}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          {next !== undefined ? <CalendarWidget next={next} /> : <Skeleton className="h-[132px] w-full rounded-card" />}
          {reach ? <WeekWidget glow={glowWeek} hasLabels={reach.labels > 0 || reach.links > 0} scans={reach.scans7} taps={reach.taps7} days={reach.days7} top={reach.top7} />
            : <Skeleton className="h-[132px] w-full rounded-card" />}
        </div>
      </div>
      </div>
      <TidySheet open={tidySheet.open} onClose={tidySheet.hide} cards={tidy ?? []} setCards={setTidy} seen={reach ? reach.scans7 : undefined} />
    </div>
  );
}
