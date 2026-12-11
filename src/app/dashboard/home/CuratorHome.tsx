"use client";
// Home for a curator (handoff CU-HOME). One screen: the one thing to do
// now, then a few rows that lead on (the next opening, agreements, artists).
import { useEffect, useState } from "react";
import { CalendarDays, FileSignature, Images } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ListSection, Row, RowIcon, Skeleton } from "@/components/ui";
import { NextStepCard } from "@/components/home/NextStepCard";
import { type ProjectView, loadProjects, opensIn, projectHref } from "@/lib/projects";
import { dealLink } from "@/lib/deals";
import { pragueHour, shortDay } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useGlow } from "@/components/home/useGlow";
import { useKept, useRefresh } from "@/lib/kept";

/** Artists who offered work to an open project and wait for an answer. */
export const offersOf = (p: ProjectView) => p.deals.filter(d => d.status === "sent" && d.started_by === d.artist_id);

export function CuratorHome() {
  const { t, tn, locale } = useT();
  // Kept across tab switches (lib/kept); the projects list is shared with Projects.
  const [name, setName] = useKept<string>("home:curator:name", "");
  const [projects, setProjects] = useKept<ProjectView[] | null>("projects:list", null);

  useRefresh("home:curator", () => {
    const sb = createClient();
    return sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const [{ data: prof }, list] = await Promise.all([
        sb.from("profiles").select("full_name").eq("id", user.id).single(),
        loadProjects(sb, user.id),
      ]);
      setName((prof?.full_name || "").trim().split(/\s+/)[0] || "");
      setProjects(list || []);
    });
  });

  const live = (projects || []).filter(p => p.status !== "done");
  const offers = live.reduce((n, p) => n + offersOf(p).length, 0);
  const toSign = live.reduce((n, p) => n + p.toSign, 0);
  const glow = useGlow("c_offers", projects ? offers : null);
  const hour = pragueHour();
  const hello = hour < 12 ? "home.morning" : hour < 18 ? "home.afternoon" : "home.evening";
  const sub = [live.length ? tn("cu.projects", live.length) : null, offers ? tn("cu.offers", offers) : null].filter(Boolean).join(" · ") || t("cu.sub_none");
  const next = live.filter(p => p.starts_on && opensIn(p) != null).sort((a, b) => (a.starts_on || "").localeCompare(b.starts_on || ""))[0];

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
      <header className="flex flex-col gap-1 pt-2">
        {projects ? <h1 className="font-display text-display leading-none text-fg">{t(hello, { name: name || "👋" })}</h1> : <Skeleton className="h-12 w-3/4" />}
        <p className="font-ui text-body text-fg-2">{projects ? (glow && offers ? <span className="am-glow">{sub}</span> : sub) : " "}</p>
      </header>

      {!projects ? <Skeleton className="h-48 w-full rounded-card" /> : <CuratorNextStep live={live} />}

      {projects && live.length > 0 && (
        <ListSection>
          {next && <Row lead={<RowIcon tone="mango"><CalendarDays size={18} aria-hidden /></RowIcon>} href={projectHref(next.id)}
            title={opensIn(next) === 0 ? t("cu.opens_today", { title: next.title }) : tn("cu.opens_in", opensIn(next) || 0, { title: next.title })}
            sub={[shortDay(next.starts_on!, locale), next.place].filter(Boolean).join(" · ")} />}
          <Row lead={<RowIcon tone="mango"><FileSignature size={18} aria-hidden /></RowIcon>} href={toSign ? "/dashboard/inbox/deals" : "/dashboard/projects"}
            title={toSign ? tn("cu.to_sign", toSign) : t("cu.all_signed")} sub={toSign ? t("cu.to_sign_sub") : t("cu.all_signed_sub")} />
          <Row lead={<RowIcon tone="mango"><Images size={18} aria-hidden /></RowIcon>} href="/dashboard/artists"
            title={t("cu.find")} sub={t("cu.find_sub")} />
        </ListSection>
      )}
    </div>
  );
}

export function CuratorNextStep({ live }: { live: ProjectView[] }) {
  const { t, tn, locale } = useT();
  // Artists offered works to an open project: answer first.
  for (const p of live) {
    const o = offersOf(p);
    if (o.length) {
      const where = p.place ? p.place.split(",")[0] : null;
      return <NextStepCard tone="mango" eyebrow={t("ve.turn")} image={o[0].works[0]?.images?.[0] ?? null}
        title={tn("cu.card_offers", o.length, { title: p.title })}
        line={[tn("cu.picked", p.works.filter(w => w.step !== "offered").length, { want: p.looking_for?.count || p.works.length }), p.starts_on && t("cu.opens_on", { date: shortDay(p.starts_on, locale) }), where].filter(Boolean).join(" · ")}
        primary={{ label: t("cu.see_offers"), href: o.length === 1 ? dealLink(o[0].id) : projectHref(p.id) }} />;
    }
  }
  // An artist said yes: the agreement is the next move.
  for (const p of live) {
    const d = p.deals.find(x => x.status === "interested");
    if (d) return <NextStepCard tone="mango" eyebrow={t("ve.turn")} image={d.works[0]?.images?.[0] ?? null}
      title={t("cu.said_yes", { who: d.other?.full_name || t("ve.an_artist") })} line={t("cu.said_yes_line", { title: p.title })}
      primary={{ label: t("ve.send_agreement_cta"), href: dealLink(d.id) }} />;
  }
  if (live.length === 0) return <NextStepCard eyebrow={t("next.next")} title={t("cu.first")} line={t("cu.first_line")}
    primary={{ label: t("cu.first_cta"), href: "/dashboard/projects?sheet=new" }}
    progress={[
      { label: t("cu.p.account"), done: true },
      { label: t("cu.p.project"), done: false },
      { label: t("cu.p.invite"), done: false },
      { label: t("cu.p.signed"), done: false },
    ]} />;
  const empty = live.find(p => p.deals.length === 0);
  if (empty) return <NextStepCard eyebrow={t("next.next")} title={t("cu.invite_first", { title: empty.title })} line={t("cu.invite_first_line")}
    primary={{ label: t("cu.find"), href: `/dashboard/artists?project=${empty.id}` }} />;
  return <NextStepCard eyebrow={t("next.next")} icon={<Images size={22} aria-hidden />} title={t("cu.find")} line={t("cu.find_sub")}
    primary={{ label: t("ve.card_browse_cta"), href: "/dashboard/artists" }} />;
}
