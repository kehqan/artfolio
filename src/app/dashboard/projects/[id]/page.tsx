"use client";
// One project (handoff CU-PROJECT), on one phone screen:
//
//   Title       name, then "Group show · Hala 7, Karlín · 6 Feb to 6 Mar"
//   Tracker     Pick artists → Agreements → Install → Open
//   Wall        the works picked so far, then dashed "Open" places up to
//               how many the curator wants (each opens Find artists)
//   Rows        offers to review · agreements · public page · details;
//               each opens a sheet (or the edit flow), nothing else
//   Pinned      Invite artists
//
// Everything comes from the project's deals (lib/projects), so nothing has
// to be kept in sync by hand.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, CalendarDays, Check, ExternalLink, FileSignature, ImageOff, Inbox, Link2, Pencil, Plus, QrCode, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, ButtonLink, ListSection, Modal, NeverEmpty, Row, RowIcon, Sheet, Skeleton, cn } from "@/components/ui";
import { AgreementSheet } from "@/components/deals/AgreementSheet";
import { useJourney } from "@/components/journey/JourneyProvider";
import { formatPrice } from "@/components/public/PublicChrome";
import { type DealView, dealLink, nextLine } from "@/lib/deals";
import { sizeLine } from "@/lib/places";
import { localDay } from "@/lib/dates";
import { shortDay } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { mediumText } from "@/lib/medium";
import { Share } from "./Share";
import { offersOf } from "../../home/CuratorHome";
import {
  type GatheredWork, type ProjectInvite, type ProjectView,
  WORK_STEP_LABEL, kindKey, loadProject, publicProjectHref,
} from "@/lib/projects";

const edit = (id: string, step: string) => `/dashboard/projects/new?id=${id}&step=${step}`;
const short = (n?: string | null) => {
  const p = (n || "").trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || "";
};

type Paper = { id: string; title: string; status: string; executed_at: string | null };
type Open = null | "offers" | "papers" | "page";

/** Where the project stands: 0 pick artists, 1 agreements, 2 install, 3 open. */
function stageOf(p: ProjectView): number {
  const t = localDay();
  if (p.starts_on && p.starts_on <= t) return 3;
  const picked = p.works.filter(w => w.step !== "offered" && w.step !== "invited");
  if (picked.length && picked.every(w => w.step === "signed") && (!p.looking_for?.count || picked.length >= p.looking_for.count)) return 2;
  if (picked.length) return 1;
  return 0;
}

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const { t, tn, locale } = useT();
  const [me, setMe] = useState<string | null>(null);
  const [p, setP] = useState<ProjectView | null>(null);
  const [missing, setMissing] = useState(false);
  const [papers, setPapers] = useState<Map<string, Paper>>(new Map());
  const [openWork, setOpenWork] = useState<GatheredWork | null>(null);
  const [agreeing, setAgreeing] = useState<DealView | null>(null);
  const [invites, setInvites] = useState<ProjectInvite[]>([]);
  const [curator, setCurator] = useState("");
  const [sheet, setSheet] = useState<Open>(null);
  const { later } = useJourney();

  const loadInvites = useCallback((id: string) => {
    createClient().from("project_invites").select("*").eq("project_id", id).order("created_at", { ascending: false })
      .then(({ data }) => setInvites((data || []) as ProjectInvite[]));
  }, []);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const view = await loadProject(sb, user.id, params.id);
    if (!view || view.owner_id !== user.id) { setMissing(true); return; }
    setP(view);
    loadInvites(view.id);
    sb.from("profiles").select("full_name").eq("id", user.id).single().then(({ data }) => setCurator(data?.full_name || ""));
    const ids = view.deals.map(d => d.contract_id).filter(Boolean) as string[];
    if (ids.length) {
      const { data } = await sb.from("contracts").select("id, title, status, executed_at").in("id", ids);
      setPapers(new Map(((data || []) as Paper[]).map(c => [c.id, c])));
    } else setPapers(new Map());
  }, [params.id, loadInvites]);

  useEffect(() => { load(); }, [load]);

  const picked = useMemo(() => (p ? p.works.filter(w => w.step !== "offered") : []), [p]);

  if (missing) return (
    <NeverEmpty title={t("pj.missing")} body={t("pj.missing_line")}
      action={<ButtonLink variant="secondary" href="/dashboard/projects">{t("cu.title")}</ButtonLink>} />
  );
  if (!p || !me) return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <Skeleton className="h-20 w-3/4" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-72 w-full rounded-card" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );

  const invite = `/dashboard/artists?project=${p.id}`;
  const finished = p.status === "done";
  const offers = offersOf(p);
  const stage = stageOf(p);
  const want = p.looking_for?.count || 0;
  const slots = Math.max(want ? want - picked.length : 0, picked.length ? 0 : 4);
  const withPaper = p.deals.filter(d => d.contract_id);
  const signedN = withPaper.filter(d => d.status === "signed" || papers.get(d.contract_id!)?.executed_at).length;
  const toSend = p.deals.filter(d => d.status === "interested");
  const waitingN = withPaper.length - signedN;
  const host = typeof window !== "undefined" ? window.location.host : "artomango.com";
  const kind = t(`cu.kind.${kindKey(p)}` as Parameters<typeof t>[0]);
  const where = p.online ? t("cu.online") : p.place || null;
  const when = p.starts_on && p.ends_on ? t("pj.from_to", { a: shortDay(p.starts_on, locale), b: shortDay(p.ends_on, locale) })
    : p.starts_on ? t("cu.opens_on", { date: shortDay(p.starts_on, locale) }) : null;
  const steps = [t("pj.s.pick"), t("pj.s.agree"), t("pj.s.install"), t("pj.s.open")];

  function finish(done: boolean) {
    if (!p) return;
    const prev = p.status;
    setP({ ...p, status: done ? "done" : "active" });
    later({
      title: done ? t("pj.finished_toast", { title: p.title }) : t("pj.reopened_toast", { title: p.title }),
      commit: async () => { await createClient().from("projects").update({ status: done ? "done" : "active" }).eq("id", p.id); },
      undo: () => setP(x => x && { ...x, status: prev }),
    });
  }

  return (
    <div className={cn("mx-auto flex w-full max-w-[640px] flex-col gap-5", !finished && "pb-28")}>
      {/* ── Title ── */}
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-display leading-[0.95] text-fg">{p.title}</h1>
        <p className="font-ui text-body text-fg-2">{[kind, where, when, finished ? t("cu.finished") : null].filter(Boolean).join(" · ")}</p>
      </header>

      {/* ── Tracker ── */}
      <ol aria-label={t("pj.progress")} className="grid grid-cols-4 gap-2">
        {steps.map((label, i) => (
          <li key={label} aria-current={i === stage ? "step" : undefined} className="flex flex-col gap-2">
            <span aria-hidden className={cn("h-2.5 rounded-pill transition-colors duration-base",
              i < stage ? "bg-ink" : i === stage ? "border-outline border-ink bg-mango" : "bg-line")} />
            <span className={cn("truncate font-ui text-body-sm", i === stage ? "font-bold text-fg" : i < stage ? "text-fg" : "text-fg-3")}>{label}</span>
          </li>
        ))}
      </ol>

      {/* ── The wall: picked works, then open places ── */}
      <section aria-label={t("pj.works")} className="rounded-card border-hair border-line bg-surface p-4">
        <ul className="am-stagger grid grid-cols-4 gap-3">
          {picked.map(w => (
            <li key={`${w.deal.id}-${w.id}`}>
              <button type="button" onClick={() => setOpenWork(w)} className="am-press flex w-full flex-col items-center gap-1.5">
                <span className="relative block aspect-square w-full overflow-hidden rounded-control bg-sunken">
                  {w.images?.[0]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={w.images[0]} alt={w.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    : <ImageOff size={20} aria-hidden className="absolute inset-0 m-auto text-fg-3" />}
                  {w.step === "signed" && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-pill bg-ink text-on-inverse"><Check size={12} aria-hidden /></span>}
                </span>
                <span className="w-full truncate text-center font-ui text-caption font-semibold text-fg-2">{short(w.deal.other?.full_name)}</span>
              </button>
            </li>
          ))}
          {!finished && Array.from({ length: slots }).map((_, i) => (
            <li key={`open-${i}`}>
              <Link href={invite} className="am-press flex w-full flex-col items-center gap-1.5" aria-label={t("pj.open_slot_aria")}>
                <span className="grid aspect-square w-full place-items-center rounded-control border-[1.5px] border-dashed border-line-strong text-fg-3 hover:border-ink hover:text-fg">
                  <Plus size={22} aria-hidden />
                </span>
                <span className="font-ui text-caption text-fg-3">{t("pj.open_slot")}</span>
              </Link>
            </li>
          ))}
        </ul>
        {picked.length === 0 && <p className="mt-3 font-ui text-body-sm text-fg-3">{t("pj.wall_empty")}</p>}
      </section>

      {/* ── Rows ── */}
      <ListSection>
        <Row onClick={() => setSheet("offers")} lead={<RowIcon tone={offers.length ? "mango" : "plain"}><Inbox size={18} aria-hidden /></RowIcon>}
          title={offers.length ? tn("pj.offers", offers.length) : t("pj.no_offers")}
          sub={offers.length ? (p.is_open ? t("pj.from_call") : t("pj.from_artists")) : p.is_open ? t("pj.call_open") : t("pj.call_closed")}
          trail={offers.length ? t("pj.new") : undefined} />
        <Row onClick={() => setSheet("papers")} lead={<RowIcon tone={toSend.length ? "mango" : "plain"}><Pencil size={18} aria-hidden /></RowIcon>}
          title={t("cu.all_signed")}
          sub={toSend.length ? tn("pj.to_send", toSend.length) : withPaper.length ? t("pj.signed_waiting", { a: signedN, b: waitingN }) : t("pj.no_papers")} />
        <Row onClick={() => setSheet("page")} lead={<RowIcon><Link2 size={18} aria-hidden /></RowIcon>}
          title={t("pj.public")}
          sub={p.is_public ? <span className="break-all">{host}{publicProjectHref(p.id)}</span> : t("pj.public_off")} />
        <Row href={edit(p.id, "when")} lead={<RowIcon><CalendarDays size={18} aria-hidden /></RowIcon>}
          title={t("pj.details")} sub={t("pj.details_sub")} />
      </ListSection>

      <div className="flex justify-center pt-2">
        <Button variant="ghost" size="sm" onClick={() => finish(!finished)}>{finished ? t("pj.reopen") : t("pj.finish")}</Button>
      </div>

      {/* ── Pinned ── */}
      {!finished && (
        <div className="am-bar-up fixed inset-x-0 z-nav mx-auto flex max-w-[640px] gap-3 border-t-hair border-line bg-page px-4 pb-3 pt-3 lg:left-[var(--shell-rail)]"
          style={{ bottom: "var(--tabbar-space, 0px)" }}>
          <Link href={invite} className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-2">
            <Send size={18} aria-hidden /> {t("pj.invite")}
          </Link>
        </div>
      )}

      {/* ── Sheets ── */}
      <Sheet open={sheet === "offers"} onClose={() => setSheet(null)} title={offers.length ? tn("pj.offers", offers.length) : t("pj.no_offers")}
        description={offers.length ? t("pj.offers_line") : undefined}>
        {offers.length ? (
          <ul className="flex flex-col divide-y divide-line">
            {offers.map(d => (
              <li key={d.id}>
                <Link href={dealLink(d.id)} className="am-press flex items-center gap-3 py-3">
                  <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-control bg-sunken">
                    {d.works[0]?.images?.[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={d.works[0].images[0]} alt="" className="h-full w-full object-cover" />
                      : <ImageOff size={18} aria-hidden className="absolute inset-0 m-auto text-fg-3" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-ui text-body font-semibold text-fg">{d.other?.full_name || t("pj.artist")}</span>
                    <span className="truncate font-ui text-body-sm text-fg-3">
                      {d.works.length > 1 ? tn("pj.n_works", d.works.length) : d.works[0]?.title || ""}{d.note ? ` · “${d.note}”` : ""}
                    </span>
                  </span>
                  <ArrowRight size={18} aria-hidden className="shrink-0 text-fg-3" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="font-ui text-body text-fg-2">{p.is_open ? t("pj.no_offers_open") : t("pj.no_offers_closed")}</p>
            <div className="flex flex-wrap gap-2">
              {!p.is_open && <Button variant="primary" onClick={() => setSheet("page")}>{t("pj.open_call")}</Button>}
              <ButtonLink variant="secondary" href={invite}>{t("cu.find")}</ButtonLink>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === "papers"} onClose={() => setSheet(null)} title={t("cu.all_signed")}
        footer={signedN > 0 ? <ButtonLink variant="secondary" href={`/dashboard/labels/make?project=${p.id}&back=/dashboard/projects/${p.id}`} className="w-full justify-center"><QrCode size={16} aria-hidden /> {t("pj.labels")}</ButtonLink> : undefined}>
        {toSend.length === 0 && withPaper.length === 0 ? (
          <p className="font-ui text-body text-fg-2">{t("pj.no_papers_line")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {toSend.map(d => (
              <li key={d.id} className="flex items-center gap-3 py-3">
                <FileSignature size={18} aria-hidden className="shrink-0 text-fg-3" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-ui text-body font-semibold text-fg">{d.other?.full_name || t("pj.artist")}</span>
                  <span className="font-ui text-body-sm text-fg-3">{t("pj.said_yes")}</span>
                </span>
                <Button size="sm" variant="primary" onClick={() => { setSheet(null); setAgreeing(d); }}>{t("pj.send")}</Button>
              </li>
            ))}
            {withPaper.map(d => {
              const c = papers.get(d.contract_id!);
              const signed = d.status === "signed" || !!c?.executed_at;
              return (
                <li key={d.id}>
                  <Link href={`/dashboard/contracts/${d.contract_id}`} className="am-press flex items-center gap-3 py-3">
                    <FileSignature size={18} aria-hidden className="shrink-0 text-fg-3" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-ui text-body font-semibold text-fg">{d.other?.full_name || t("pj.artist")}</span>
                      <span className="truncate font-ui text-body-sm text-fg-3">{c?.title || t("pj.agreement")}</span>
                    </span>
                    <span className={cn("shrink-0 rounded-pill px-2.5 py-0.5 font-ui text-caption font-bold", signed ? "bg-ink text-on-inverse" : "bg-sunken text-fg-2")}>
                      {signed ? t("pj.signed") : t("pj.waiting")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>

      <Sheet open={sheet === "page"} onClose={() => setSheet(null)} title={t("pj.public")}>
        <Share p={p} curator={curator} invites={invites}
          onChange={patch => setP(x => x && { ...x, ...patch })}
          onInvited={() => loadInvites(p.id)} />
      </Sheet>

      {openWork && <WorkSheet w={openWork} papers={papers} onClose={() => setOpenWork(null)} onAgree={() => { setAgreeing(openWork.deal); setOpenWork(null); }} />}
      {agreeing && <AgreementSheet deal={agreeing} me={me} onClose={() => setAgreeing(null)} onSent={load} />}
    </div>
  );
}

function WorkSheet({ w, papers, onClose, onAgree }: { w: GatheredWork; papers: Map<string, Paper>; onClose: () => void; onAgree: () => void }) {
  const { t, locale } = useT();
  const d = w.deal;
  const paper = d.contract_id ? papers.get(d.contract_id) : null;
  const rows: [string, string | null | undefined][] = [
    [t("pw.artist"), d.other?.full_name],
    [t("pw.size"), sizeLine(w, locale)],
    [t("pw.medium"), mediumText(w.medium, locale)],
    [t("pw.price"), formatPrice(w.price, w.currency) || null],
    [t("pw.status"), t(WORK_STEP_LABEL[w.step])],
    [t("pw.agreement"), paper ? (paper.executed_at ? t("pw.signed") : t("pw.waiting")) : d.status === "interested" ? t("pw.ready") : null],
  ];
  return (
    <Modal open onClose={onClose} size="md" title={w.title}
      footer={<>
        <ButtonLink variant="ghost" href={`/artwork/${w.id}/passport`} target="_blank" className="mr-auto"><ExternalLink size={14} aria-hidden /> {t("pw.details")}</ButtonLink>
        {d.status === "interested"
          ? <Button variant="primary" onClick={onAgree}><FileSignature size={15} aria-hidden /> {t("pw.send")}</Button>
          : paper
            ? <ButtonLink variant="primary" href={`/dashboard/contracts/${paper.id}`}><FileSignature size={15} aria-hidden /> {t("pw.open")}</ButtonLink>
            : <ButtonLink variant="secondary" href={dealLink(d.id)}>{t("pw.deal")} <ArrowRight size={15} aria-hidden /></ButtonLink>}
      </>}>
      <div className="flex flex-col gap-4">
        <div className="relative aspect-[4/3] overflow-hidden rounded-card border-hair border-line bg-sunken">
          {w.images?.[0]
            // eslint-disable-next-line @next/next/no-img-element
            ? <img loading="lazy" decoding="async" src={w.images[0]} alt={w.title} className="absolute inset-0 h-full w-full object-contain p-4" />
            : <ImageOff size={26} aria-hidden className="absolute inset-0 m-auto text-fg-3" />}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-ui text-body-sm">
          {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="contents"><dt className="text-fg-3">{k}</dt><dd className="text-fg">{v}</dd></div>)}
        </dl>
        <p className="flex items-center gap-2 rounded-control bg-sunken px-3 py-2 font-ui text-body-sm text-fg-2">
          {w.step === "signed" ? <Check size={15} aria-hidden className="shrink-0 text-ok" /> : null}{nextLine(d, d.venue_id, locale)}
        </p>
      </div>
    </Modal>
  );
}
