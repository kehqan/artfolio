"use client";
// One deal, one screen (handoff VE-OFFER / AR-DEAL). The works big and
// swipeable, who and what in one line, their note, where it stands, and
// only the buttons that make sense now, pinned at the bottom.
import { mediumText } from "@/lib/medium";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NeverEmpty, Skeleton, cn } from "@/components/ui";
import { Gallery } from "@/components/public/Gallery";
import { AgreementSheet } from "@/components/deals/AgreementSheet";
import { TakeBackSheet } from "@/components/deals/TakeBackSheet";
import { useJourney } from "@/components/journey/JourneyProvider";
import { type DealView, isClosed, loadDeals, setStatus, stepIndex } from "@/lib/deals";
import { sizeLine } from "@/lib/places";
import { formatMoney } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

const STEP_KEYS: MessageKey[] = ["deal.step.offered", "deal.step.interested", "deal.step.agreement", "deal.step.signed"];

export default function DealPage() {
  const { t, locale } = useT();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast, later } = useJourney();
  const [me, setMe] = useState<string | null>(null);
  const [d, setD] = useState<DealView | null | undefined>(undefined);
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [agreeing, setAgreeing] = useState(false);
  const [takingBack, setTakingBack] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const list = await loadDeals(sb, user.id);
    const deal = list?.find(x => x.id === id) ?? null;
    setD(deal);
    if (deal?.contract_id && deal.status === "agreement_sent") {
      const { data: c } = await sb.from("contracts").select("initiator_id, initiator_signed_at, counterparty_signed_at").eq("id", deal.contract_id).maybeSingle();
      if (c) setSigned(c.initiator_id === user.id ? !!c.initiator_signed_at : !!c.counterparty_signed_at);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (d === undefined) return <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4"><Skeleton className="aspect-square w-full rounded-card" /><Skeleton className="h-10 w-2/3" /></div>;
  if (!d || !me) {
    return <NeverEmpty title={t("deal.gone")} body={t("deal.gone_body")}
      action={<Link href="/dashboard/inbox/deals" className="am-press inline-flex h-12 items-center rounded-control border-outline border-ink bg-surface px-5 font-ui text-control font-bold shadow-hard-1">{t("inbox.deals")}</Link>} />;
  }

  const iAmVenue = d.venue_id === me;
  const iStarted = d.started_by === me;
  const who = d.other?.full_name || (iAmVenue ? t("ve.an_artist") : t("deal.a_place"));
  const w = d.works[0];
  const images = d.works.flatMap(x => (x.images?.length ? [x.images[0]] : []));
  const title = [w?.title || t("works.untitled"), d.works.length > 1 ? `+ ${d.works.length - 1}` : ""].filter(Boolean).join(" ");
  const line = [iAmVenue ? who : null, mediumText(w?.medium, locale), w && sizeLine(w, locale), w?.wall_terms === "loan" ? null : formatMoney(w?.price, w?.currency),
    ...d.works.slice(1).map(x => `+ ${x.title}`)].filter(Boolean).join(" · ");
  const step = stepIndex(d.status);
  const closed = isClosed(d);
  const chat = d.conversation_id ? `/dashboard/inbox?c=${d.conversation_id}` : null;

  const lineFor = (s: "interested" | "declined" | "withdrawn") => t(`deal.say.${s}.${iAmVenue ? "venue" : "artist"}` as MessageKey);

  async function interested() {
    if (!d || !me) return;
    setBusy(true); setError("");
    const ok = await setStatus(createClient(), d, me, "interested", lineFor("interested"));
    setBusy(false);
    if (!ok) { setError(t("deal.failed")); return; }
    setD({ ...d, status: "interested" });
    if (iAmVenue) toast({ title: t("deal.toast_interested_venue", { who }), body: t("deal.toast_interested_venue_body"), action: { label: t("deal.send_now"), onClick: () => setAgreeing(true) } });
    else toast({ title: t("deal.toast_interested_artist", { who }), body: t("deal.toast_interested_artist_body") });
  }
  function close(status: "declined" | "withdrawn") {
    if (!d || !me) return;
    const before = d.status;
    setD({ ...d, status });
    later({
      title: status === "declined" ? t("deal.passed") : t("deal.withdrawn"),
      body: status === "declined" ? t("deal.passed_body", { who }) : t("deal.withdrawn_body", { who }),
      commit: async () => { const ok = await setStatus(createClient(), d, me, status, lineFor(status)); if (!ok) { setD(x => x && { ...x, status: before }); setError(t("deal.failed")); } },
      undo: () => setD(x => x && { ...x, status: before }),
    });
  }

  // The buttons for right now.
  const btn = "am-press flex h-14 flex-1 items-center justify-center gap-2 rounded-control border-outline border-ink font-ui text-body font-bold";
  const primary = cn(btn, "bg-mango text-on-mango shadow-hard-1");
  const secondary = cn(btn, "bg-surface text-fg");
  let actions: React.ReactNode = null;
  if (closed) actions = chat ? <Link href={chat} className={secondary}><MessageSquare size={18} aria-hidden /> {t("deal.message", { who: who.split(" ")[0] })}</Link> : null;
  else if (d.status === "sent" && !iStarted) actions = <>
    <button type="button" onClick={() => close("declined")} className={secondary}>{t("deal.not_this_time")}</button>
    <button type="button" onClick={interested} disabled={busy} className={primary}>{busy ? t("common.one_moment") : t("deal.interested")}</button>
  </>;
  else if (d.status === "sent" || (d.status === "interested" && !iAmVenue)) actions = <>
    <button type="button" onClick={() => setTakingBack(true)} className={secondary}>{t("deal.withdraw")}</button>
    {chat && <Link href={chat} className={primary}><MessageSquare size={18} aria-hidden /> {t("deal.message", { who: who.split(" ")[0] })}</Link>}
  </>;
  else if (d.status === "interested" && iAmVenue) actions = <button type="button" onClick={() => setAgreeing(true)} className={primary}>{t("ve.send_agreement_cta")}</button>;
  else if (d.status === "agreement_sent" && d.contract_id) actions = <Link href={`/dashboard/contracts/${d.contract_id}`} className={signed ? secondary : primary}>{signed ? t("deal.see_agreement") : t("deal.review_sign")}</Link>;
  else if (d.status === "signed") actions = <>
    {d.contract_id && <Link href={`/dashboard/contracts/${d.contract_id}`} className={secondary}>{t("deal.see_agreement")}</Link>}
    <Link href={`/dashboard/labels/make?deal=${d.id}&back=/dashboard/inbox/deals/${d.id}`} className={primary}>{t("walls.labels")}</Link>
  </>;

  const status = closed ? t(d.status === "declined" ? (iStarted ? "deal.state.declined_them" : "deal.state.declined_me") : (iStarted ? "deal.state.withdrawn_me" : "deal.state.withdrawn_them"), { who })
    : d.status === "sent" ? (iStarted ? t("deal.state.waiting", { who }) : null)
    : d.status === "interested" ? (iAmVenue ? null : t("deal.state.agreement_coming", { who }))
    : d.status === "agreement_sent" ? (signed ? t("deal.state.waiting_sign", { who }) : null)
    : t("deal.state.signed");

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 pb-24 lg:pb-8">
      <Gallery images={images} alt={w?.title || ""} className="aspect-[5/4]" />
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg sm:text-display">{title}</h1>
        {line && <p className="font-ui text-body-sm text-fg-2">{line}</p>}
        {!iAmVenue && <p className="font-ui text-body-sm text-fg-3">{[t("deal.with", { who }), d.post?.title].filter(Boolean).join(" · ")}</p>}
        {iAmVenue && d.post?.title && <p className="font-ui text-body-sm text-fg-3">{t("ve.for_post", { post: d.post.title })}</p>}
      </div>
      {d.note && (
        <blockquote className="rounded-card border-hair border-line bg-surface p-4 font-ui text-body text-fg">&ldquo;{d.note}&rdquo;</blockquote>
      )}
      <ol className="grid grid-cols-4 gap-2" aria-label={t(STEP_KEYS[Math.max(step, 0)])}>
        {STEP_KEYS.map((k, i) => (
          <li key={k} className="flex flex-col gap-1.5">
            <span aria-hidden className={cn("h-2 rounded-pill", closed ? "bg-line" : i < step ? "bg-ink" : i === step ? "border-outline border-ink bg-mango" : "bg-line")} />
            <span className={cn("truncate font-ui text-caption", !closed && i === step ? "font-bold text-fg" : i < step ? "text-fg" : "text-fg-3")}>{t(k)}</span>
          </li>
        ))}
      </ol>
      {status && <p className="font-ui text-body-sm text-fg-2">{status}</p>}
      {error && <p role="alert" className="font-ui text-body-sm text-bad">{error}</p>}
      {d.status !== "sent" && chat && !closed && (
        <Link href={chat} className="am-press inline-flex w-fit items-center gap-1.5 font-ui text-label font-semibold text-fg underline underline-offset-4"><MessageSquare size={15} aria-hidden /> {t("deal.message", { who: who.split(" ")[0] })}</Link>
      )}

      {actions && (
        <div className="am-bar-up fixed inset-x-0 z-nav mx-auto flex max-w-[640px] gap-3 bg-page/95 px-4 pb-3 pt-3 backdrop-blur lg:static lg:mx-0 lg:max-w-none lg:bg-transparent lg:px-0 lg:backdrop-blur-none"
          style={{ bottom: "var(--tabbar-space, 0px)" }}>{actions}</div>
      )}
      <TakeBackSheet open={takingBack} who={who} title={w?.title || t("works.untitled")} onClose={() => setTakingBack(false)} onConfirm={() => close("withdrawn")} />
      <AgreementSheet deal={agreeing ? d : null} me={me} onClose={() => setAgreeing(false)} onSent={() => { setAgreeing(false); load(); router.refresh(); }} />
    </div>
  );
}
