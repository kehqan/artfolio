"use client";
// One agreement: the terms on the left, who signed and the key dates on
// the right. Signing itself is recorded by the database.
import { mediumText } from "@/lib/medium";
import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar, Check, CheckCircle2, ChevronRight, Clock, Copy, ImageIcon, Send, Shield, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Avatar, Badge, Button, ButtonLink, Card, EmptyState, Input, Modal, Skeleton, cn } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { useJourney } from "@/components/journey/JourneyProvider";
import { track } from "@/lib/analytics";
import { useT, type Locale } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { formatDate, formatMoney, formatTime } from "@/lib/format";

const TYPE_LABEL: Record<string, MessageKey> = {
  exhibition: "ctr.type_exhibition", collaboration: "ctr.type_collaboration", commission: "ctr.type_commission", general: "ctr.type_general",
};
const STATUS: Record<string, { label: MessageKey; tone: BadgeTone }> = {
  draft: { label: "ctr.st_draft", tone: "neutral" },
  sent: { label: "ctr.st_sent", tone: "warn" },
  partially_signed: { label: "ctr.st_partially_signed", tone: "info" },
  signed: { label: "ctr.st_signed", tone: "ok" },
  cancelled: { label: "ctr.st_cancelled", tone: "neutral" },
  expired: { label: "ctr.st_expired", tone: "neutral" },
};
const TRANSPORT: Record<string, MessageKey> = { artist: "ctr.tr_artist", venue: "ctr.tr_venue", shared: "ctr.tr_shared" };
const IP: Record<string, MessageKey> = { "50/50": "ctr.ip_5050", initiator: "ctr.ip_initiator", counterparty: "ctr.ip_counterparty", custom: "ctr.ip_custom" };
const DELIVERY: Record<string, MessageKey> = { pickup: "ctr.dl_pickup", shipping: "ctr.dl_shipping", digital: "ctr.dl_digital", venue: "ctr.dl_venue" };
const ROLE: Record<string, MessageKey> = { artist: "ctr.role_artist", venue: "ctr.role_venue", gallery: "ctr.role_venue", curator: "ctr.role_curator", collector: "ctr.role_collector" };

const day = (d: string | null | undefined, l: Locale) => d ? formatDate(d.length === 10 ? d : new Date(d), l) : null;
const stamp = (d: string | null | undefined, l: Locale) => d ? `${formatDate(new Date(d), l)} ${formatTime(d, l)}` : "";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card padding="lg">
      <h2 className="mb-3 font-display text-h3 text-fg">{title}</h2>
      {children}
    </Card>
  );
}

/** A label and value; rows with nothing in them aren't shown. */
function Terms({ rows }: { rows: [string, React.ReactNode][] }) {
  const { t } = useT();
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!shown.length) return <p className="font-ui text-body-sm text-fg-3">{t("ctr.nothing")}</p>;
  return (
    <dl className="divide-y divide-line">
      {shown.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="font-ui text-body-sm text-fg-2">{k}</dt>
          <dd className="text-right font-ui text-body-sm font-semibold text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
const Prose = ({ children }: { children: React.ReactNode }) => <p className="whitespace-pre-wrap font-ui text-body leading-relaxed text-fg-2">{children}</p>;

/** Same name, ignoring case, accents and extra spaces. */
const plainName = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

function SignBlock({ name, role, signed, signedAt, signature, canSign, sigName, onSigChange, onSign, signing, mustMatch, blocked }: {
  name: string; role: string; signed: boolean; signedAt?: string | null; signature?: string | null; canSign: boolean;
  sigName: string; onSigChange: (v: string) => void; onSign: () => void; signing: boolean;
  /** The signer's account name: the typed name has to be this one. */
  mustMatch?: string | null;
  /** Theirs to sign, but the agreement is missing something. */
  blocked?: boolean;
}) {
  const [agreed, setAgreed] = useState(false);
  const { t, locale } = useT();
  // Round 2 testers signed "Marek Dvořák" on Lena's account and Sign lit up.
  const nameOk = !mustMatch || plainName(sigName) === plainName(mustMatch);
  return (
    <div className={cn("flex flex-col gap-3 rounded-control border-hair p-4", signed ? "border-ok bg-ok-well" : "border-line bg-surface")}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-ui text-label font-semibold text-fg">{name}</span>
          <span className="font-ui text-caption text-fg-3">{ROLE[role] ? t(ROLE[role]) : role}</span>
        </span>
        {signed
          ? <Badge tone="ok"><CheckCircle2 size={12} aria-hidden /> {t("ctr.signed")}</Badge>
          : <Badge tone="neutral"><Clock size={12} aria-hidden /> {t("ctr.not_yet")}</Badge>}
      </div>
      {signed ? (
        <div>
          <p className="font-serif text-h3 italic text-fg">{signature}</p>
          <p className="font-ui text-caption text-fg-3">{stamp(signedAt, locale)}</p>
        </div>
      ) : canSign ? (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="font-ui text-label font-semibold text-fg">{t("ctr.type_name")}</span>
            <Input value={sigName} onChange={e => onSigChange(e.target.value)} placeholder={mustMatch || t("ctr.your_name")} className="font-serif italic" />
            {mustMatch && <span className={cn("font-ui text-caption", sigName.trim() && !nameOk ? "font-semibold text-bad" : "text-fg-3")}>{t("ctr.type_as", { name: mustMatch })}</span>}
          </label>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-ink" />
            <span className="font-ui text-body-sm text-fg-2">
              {t("ctr.agree")}
            </span>
          </label>
          <Button variant="primary" onClick={onSign} disabled={!sigName.trim() || !nameOk || !agreed || signing}>
            <Check size={15} aria-hidden /> {signing ? t("ctr.signing") : t("ctr.sign")}
          </Button>
        </>
      ) : (
        <p className="font-ui text-body-sm text-fg-3">{blocked ? t("ctr.cant_sign") : t("ctr.waiting_them")}</p>
      )}
    </div>
  );
}

function SigningRecord({ signatures, termsHash }: { signatures: any[]; termsHash: string }) {
  if (!termsHash && signatures.length === 0) return null;
  const mismatch = signatures.some(s => termsHash && s.terms_hash !== termsHash);
  const { t, locale } = useT();
  return (
    <details className="rounded-control border-hair border-line bg-sunken px-3 py-2.5">
      <summary className="cursor-pointer font-ui text-label font-semibold text-fg">{t("ctr.record")}</summary>
      <div className="mt-2 flex flex-col gap-1.5 font-ui text-caption text-fg-2">
        {signatures.map(sig => (
          <p key={sig.party}>
            <span className="font-semibold text-fg">{sig.signer_name}</span>
            {sig.signer_email ? ` (${sig.signer_email})` : ""} {t("ctr.rec_line", { when: stamp(sig.signed_at, locale), how: sig.signed_via === "account" ? t("ctr.rec_account") : t("ctr.rec_link") })}
            {sig.ip_address ? `, IP ${sig.ip_address}` : ""}.
          </p>
        ))}
        {termsHash && <p className="break-all">{t("ctr.fingerprint")} <code>{termsHash}</code></p>}
        {mismatch && <p className="font-semibold text-bad">{t("ctr.mismatch")}</p>}
      </div>
    </details>
  );
}

export default function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [contract,  setContract]  = useState<any>(null);
  const [artworks,  setArtworks]  = useState<any[]>([]);
  const [myId,      setMyId]      = useState("");
  const [loading,   setLoading]   = useState(true);
  const [copied,    setCopied]    = useState(false);
  const [signing,   setSigning]   = useState(false);
  const [mySig,     setMySig]     = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [sendingDraft, setSendingDraft] = useState(false);
  const [signError, setSignError] = useState("");
  const { toast, celebrate } = useJourney();
  const [signatures, setSignatures] = useState<any[]>([]);
  const [termsHash, setTermsHash] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const { t, locale } = useT();

  useEffect(() => { load(); }, [id]);

  async function load() {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setLoading(false); return null; }
    setMyId(user.id);

    const { data: c } = await sb.from("contracts").select("*").eq("id", id).single();
    setContract(c);
    // Signed by both: the deal it came from is done.
    if (c?.executed_at) sb.from("deals").update({ status: "signed" }).eq("contract_id", id).eq("status", "agreement_sent").then(() => {});

    const [{ data: sigs }, { data: hash }] = await Promise.all([
      sb.from("contract_signatures").select("party, signer_name, signer_email, signed_via, ip_address, signed_at, terms_hash").eq("contract_id", id).order("signed_at"),
      sb.rpc("contract_terms_hash", { p_contract_id: id }),
    ]);
    setSignatures(sigs || []);
    // Names from the accounts, for parties the agreement left unnamed and for
    // checking the typed signature.
    const ids = [user.id, c?.initiator_id, c?.counterparty_id].filter(Boolean) as string[];
    const { data: ppl } = await sb.from("profiles").select("id, full_name, username").in("id", ids);
    setNames(Object.fromEntries((ppl || []).map((p: { id: string; full_name: string | null; username: string | null }) => [p.id, p.full_name || p.username || ""])));
    setTermsHash(typeof hash === "string" ? hash : "");

    if (c) {
      const { data: ca } = await sb.from("contract_artworks")
        .select("artwork_id, notes, artworks(id,title,images,medium,price,currency,status)")
        .eq("contract_id", id);
      setArtworks((ca || []).map((r: any) => ({ ...r.artworks, notes: r.notes })));
    }
    setLoading(false);
    return c;
  }

  // The database records the signature (time, IP, terms fingerprint), sets the
  // status, and on full execution writes provenance and calendar dates for
  // both parties.
  async function handleSign() {
    if (!mySig.trim() || signing) return;
    setSigning(true);
    setSignError("");
    const sb = createClient();
    const isInitiator = contract.initiator_id === myId;
    const now = new Date().toISOString();
    const update = isInitiator
      ? { initiator_signed_at: now, initiator_signature: mySig.trim() }
      : { counterparty_signed_at: now, counterparty_signature: mySig.trim() };

    const { data, error } = await sb.from("contracts").update(update).eq("id", id).select("id");
    let after: Awaited<ReturnType<typeof load>> | undefined;
    if (error || !data?.length) {
      // An earlier tap may have gone through while its answer got lost.
      after = await load().catch(() => undefined);
      const signedNow = after && (isInitiator ? after.initiator_signed_at : after.counterparty_signed_at);
      if (!signedNow) {
        setSigning(false);
        setSignError(/fetch|network/i.test(error?.message || "")
          ? t("ctr.err_net")
          : t("ctr.err_save"));
        return;
      }
    }
    setSigning(false);
    after = after ?? await load();
    track("agreement_signed", { via: "account", done: !!(after?.executed_at || after?.status === "signed") });
    const { count: signedBefore } = await sb.from("contracts").select("id", { count: "exact", head: true })
      .or(`initiator_id.eq.${myId},counterparty_id.eq.${myId}`).not("executed_at", "is", null);
    const other = isInitiator ? contract.counterparty_name : contract.initiator_name;
    if (after?.executed_at || after?.status === "signed") {
      // Next step after a deal: print the wall labels (lib/labels).
      const { data: deal } = await sb.from("deals").select("id").eq("contract_id", id).maybeSingle();
      const labels = deal ? { label: t("ctr.print_labels"), href: `/dashboard/labels/make?deal=${(deal as { id: string }).id}` } : null;
      const planner = { label: t("ctr.see_calendar"), href: "/dashboard/calendar" };
      const shown = await celebrate("first_signed", {
        title: t("ctr.deal_title"),
        body: labels
          ? t("ctr.deal_body_labels")
          : t("ctr.deal_body"),
        image: artworks[0]?.images?.[0] || null,
        primary: labels || planner,
        secondary: labels ? planner : undefined,
      }, (signedBefore ?? 0) <= 1);
      if (!shown) toast({ title: t("ctr.both_toast"), body: labels ? t("ctr.both_toast_labels") : t("ctr.both_toast_dates"), action: labels || { label: t("ctr.open_calendar"), href: "/dashboard/calendar" } });
    } else {
      toast({ title: t("ctr.signed"), body: t("ctr.signed_toast_body", { who: other || t("ctr.other_side") }) });
    }
  }

  async function handleCancel() {
    setCancelling(true);
    const sb = createClient();
    await sb.from("contracts").update({ status: "cancelled" }).eq("id", id);
    setCancelling(false);
    setConfirmCancel(false);
    load();
  }

  function copySigningLink() {
    const url = `${window.location.origin}/contracts/sign/${id}${contract?.counterparty_token ? `?t=${encodeURIComponent(contract.counterparty_token)}` : ""}`;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  async function sendDraft() {
    setSendingDraft(true);
    await createClient().from("contracts").update({ status: "sent" }).eq("id", id);
    setSendingDraft(false);
    load();
  }

  if (loading) return (
    <div className="flex flex-col gap-4"><Skeleton className="h-10 w-1/2 rounded-control" /><Skeleton className="h-64 rounded-card" /></div>
  );

  if (!contract) return (
    <EmptyState title={t("ctr.not_found")} description={t("ctr.not_found_body")}
      action={<ButtonLink href="/dashboard/contracts" variant="secondary"><ArrowLeft size={15} aria-hidden /> {t("ctr.back")}</ButtonLink>} />
  );

  const c = contract;
  const st = STATUS[c.status] || STATUS.draft;
  const isInitiator = c.initiator_id === myId;
  const iSigned = !!c.initiator_signed_at;
  const theySigned = !!c.counterparty_signed_at;
  const executed = c.status === "signed";
  const isExternal = !c.counterparty_id;
  const isDraft = c.status === "draft";
  const isCancelled = c.status === "cancelled";
  // What an agreement can't be signed without (round 2 testers were asked to
  // sign one with no work, no dates and no terms).
  const missing: string[] = [];
  if ((c.contract_type === "exhibition" || c.contract_type === "consignment") && artworks.length === 0) missing.push(t("ctr.m_work"));
  if (!c.start_date) missing.push(t("ctr.m_start"));
  if (c.contract_type === "exhibition" && !c.end_date) missing.push(t("ctr.m_end"));
  if (c.contract_type === "exhibition" && c.commission_pct == null) missing.push(t("ctr.m_share"));
  if (c.contract_type === "commission" && c.commission_fee == null) missing.push(t("ctr.m_fee"));
  if (c.contract_type === "general" && !c.agreed_terms && !c.description) missing.push(t("ctr.m_terms"));
  const incomplete = missing.length > 0;
  const needsMe = !isDraft && !isCancelled && !executed && (isInitiator ? !iSigned : !theySigned);
  const nameOf = (n: string | null | undefined, pid: string | null | undefined, role: string) => n || (pid && names[pid]) || (ROLE[role] ? t(ROLE[role]) : t("ctr.other_side"));
  const initiatorName = nameOf(c.initiator_name, c.initiator_id, c.initiator_role);
  // Opened by the other side through their link: that other side is me.
  const counterName = nameOf(c.counterparty_name, c.counterparty_id || (!isInitiator ? myId : null), c.counterparty_role);
  const myName = names[myId] || null;
  const otherName = isInitiator ? counterName : initiatorName;
  const money = (v: any) => v != null && v !== "" ? formatMoney(Number(v), "CZK") : null;

  const dates = ([
    [t("ctr.d_starts"), c.start_date], [t("ctr.d_hanging"), c.installation_date], [t("ctr.d_opening"), c.opening_event_date],
    [t("ctr.d_deposit_due"), c.deposit_due_date], [t("ctr.d_rest_due"), c.final_payment_date], [t("ctr.d_ends"), c.end_date],
    [t("ctr.d_taking_down"), c.deinstallation_date], [t("ctr.d_back_by"), c.unsold_return_by],
  ] as [string, string | null][]).filter(([, d]) => d).sort((a, b) => (a[1] || "").localeCompare(b[1] || ""));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <ButtonLink href="/dashboard/contracts" variant="ghost" size="sm" aria-label={t("ctr.back")} className="mt-1"><ArrowLeft size={16} aria-hidden /></ButtonLink>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={st.tone}>{t(st.label)}</Badge>
              <span className="font-ui text-caption text-fg-3">{t(TYPE_LABEL[c.contract_type] || "ctr.type_any")}</span>
              {c.reference_number && <span className="font-mono text-caption text-fg-3">{c.reference_number}</span>}
            </div>
            <h1 className="mt-1 font-display text-h2 text-fg">{c.title}</h1>
          </div>
        </div>
        {!executed && !isCancelled && isInitiator && (
          <Button variant="ghost" onClick={() => setConfirmCancel(true)} className="shrink-0"><XCircle size={15} aria-hidden /> {t("ctr.cancel")}</Button>
        )}
      </div>

      {executed && (
        <Alert tone="ok">{t("ctr.signed_both_on", { date: day(c.executed_at, locale) || "" })}</Alert>
      )}
      {!executed && !isCancelled && incomplete && (
        <Alert tone="bad">{t("ctr.incomplete", { what: missing.join(", "), who: otherName })}</Alert>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Section title={t("ctr.s_basics")}>
            {c.description && <div className="mb-3"><Prose>{c.description}</Prose></div>}
            <Terms rows={[[t("ctr.d_starts"), day(c.start_date, locale)], [t("ctr.d_ends"), day(c.end_date, locale)], [t("ctr.venue_place"), c.venue_name], [t("ctr.address"), c.venue_address]]} />
          </Section>

          {c.contract_type === "exhibition" && (
            <Section title={t("ctr.s_show")}>
              <Terms rows={[
                [t("ctr.venue_share"), c.commission_pct != null ? `${c.commission_pct} %` : null],
                [t("ctr.transport"), TRANSPORT[c.transport_by] ? t(TRANSPORT[c.transport_by]) : c.transport_by],
                [t("ctr.insurance"), c.artwork_insurance ? `${t("ctr.insured")}${c.insurance_value ? `, ${money(c.insurance_value)}` : ""}` : t("ctr.not_included")],
                [t("ctr.d_hanging"), day(c.installation_date, locale)], [t("ctr.d_opening"), day(c.opening_event_date, locale)],
                [t("ctr.d_taking_down"), day(c.deinstallation_date, locale)], [t("ctr.d_back_by"), day(c.unsold_return_by, locale)],
              ]} />
            </Section>
          )}

          {c.contract_type === "collaboration" && (
            <Section title={t("ctr.s_together")}>
              <Terms rows={[[t("ctr.who_owns"), IP[c.ip_split] ? t(IP[c.ip_split]) : c.ip_split], [t("ctr.money_split"), c.revenue_split], [t("ctr.credit"), c.credit_line]]} />
              {c.deliverables && <div className="mt-3 border-t-hair border-line pt-3"><p className="mb-1 font-ui text-label font-semibold text-fg">{t("ctr.who_delivers")}</p><Prose>{c.deliverables}</Prose></div>}
            </Section>
          )}

          {c.contract_type === "commission" && (
            <Section title={t("ctr.s_commission")}>
              <Terms rows={[
                [t("ctr.fee"), money(c.commission_fee)],
                [t("ctr.deposit"), c.deposit_pct != null ? `${c.deposit_pct} %${c.commission_fee ? `, ${money(Math.round(c.commission_fee * c.deposit_pct / 100))}` : ""}` : null],
                [t("ctr.d_deposit_due"), day(c.deposit_due_date, locale)], [t("ctr.d_rest_due"), day(c.final_payment_date, locale)],
                [t("ctr.rounds"), c.revision_rounds], [t("ctr.delivery"), DELIVERY[c.delivery_method] ? t(DELIVERY[c.delivery_method]) : c.delivery_method],
              ]} />
              {c.artwork_specs && <div className="mt-3 border-t-hair border-line pt-3"><p className="mb-1 font-ui text-label font-semibold text-fg">{t("ctr.the_work")}</p><Prose>{c.artwork_specs}</Prose></div>}
            </Section>
          )}

          {c.contract_type === "general" && c.agreed_terms && <Section title={t("ctr.s_agreed")}><Prose>{c.agreed_terms}</Prose></Section>}
          {c.special_conditions && <Section title={t("ctr.s_extra")}><Prose>{c.special_conditions}</Prose></Section>}

          {artworks.length > 0 && (
            <Section title={t("ctr.s_works", { n: artworks.length })}>
              <ul className="flex flex-col gap-2">
                {artworks.map((aw: any) => {
                  const img = Array.isArray(aw.images) ? aw.images[0] : null;
                  return (
                    <li key={aw.id}>
                      <Link href={`/dashboard/artworks/${aw.id}`} className="flex items-center gap-3 rounded-control border-hair border-line px-2.5 py-2 hover:border-ink">
                        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-chip bg-sunken">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {img ? <img loading="lazy" decoding="async" src={img} alt="" className="h-full w-full object-contain" /> : <ImageIcon size={15} aria-hidden className="text-fg-3" />}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-ui text-label font-semibold text-fg">{aw.title}</span>
                          <span className="truncate font-ui text-caption text-fg-3">{[mediumText(aw.medium, locale), aw.price ? formatMoney(aw.price, aw.currency) : null].filter(Boolean).join(" · ") || t("ctr.no_details")}</span>
                        </span>
                        {executed && <Badge tone="ok"><Shield size={11} aria-hidden /> {t("ctr.in_passport")}</Badge>}
                        <ChevronRight size={15} aria-hidden className="shrink-0 text-fg-3" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>

        {/* On a phone, put signing first when it's waiting on you. */}
        <div className={cn("flex flex-col gap-6", needsMe && "order-first lg:order-none")}>
          <Section title={t("ctr.s_between")}>
            <ul className="flex flex-col gap-2">
              {[
                { name: initiatorName, role: c.initiator_role, done: iSigned, you: isInitiator, ext: false },
                { name: counterName, role: c.counterparty_role, done: theySigned, you: !isInitiator, ext: isExternal && isInitiator },
              ].map((p, i) => (
                <li key={i} className="flex items-center gap-3 rounded-control border-hair border-line px-3 py-2.5">
                  <Avatar name={p.name} size="sm" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-ui text-label font-semibold text-fg">{p.name}{p.you ? ` ${t("ctr.you")}` : ""}</span>
                    <span className="truncate font-ui text-caption text-fg-3">{ROLE[p.role] ? t(ROLE[p.role]) : p.role}{p.ext ? ` · ${t("ctr.not_on")}` : ""}</span>
                  </span>
                  {p.done && <CheckCircle2 size={17} aria-label={t("ctr.signed")} className="shrink-0 text-ok" />}
                </li>
              ))}
            </ul>
            {isExternal && isInitiator && !executed && !isCancelled && !isDraft && (
              <div className="mt-3 flex flex-col gap-2 rounded-control bg-sunken p-3">
                <p className="font-ui text-body-sm text-fg-2">{c.counterparty_email ? t("ctr.emailed", { email: c.counterparty_email }) : t("ctr.send_link", { name: c.counterparty_name })}</p>
                <Button variant="secondary" size="sm" onClick={copySigningLink} aria-live="polite">
                  {copied ? <><Check size={14} aria-hidden /> {t("ctr.copied")}</> : <><Copy size={14} aria-hidden /> {t("ctr.copy_link")}</>}
                </Button>
              </div>
            )}
          </Section>

          {isDraft && isInitiator && (
            <Card padding="lg">
              <p className="mb-3 font-ui text-body-sm text-fg-2">{t("ctr.draft_note", { name: c.counterparty_name })}</p>
              <Button variant="primary" onClick={sendDraft} disabled={sendingDraft} className="w-full">
                <Send size={15} aria-hidden /> {sendingDraft ? t("ctr.sending") : t("ctr.send")}
              </Button>
            </Card>
          )}

          {!isCancelled && !isDraft && (
            <Section title={t("ctr.s_signatures")}>
              <div className="flex flex-col gap-3">
                <SignBlock name={initiatorName} role={c.initiator_role} signed={iSigned} signedAt={c.initiator_signed_at}
                  signature={c.initiator_signature} canSign={isInitiator && !iSigned && !incomplete} mustMatch={isInitiator ? myName : null} blocked={isInitiator && !iSigned && incomplete}
                  sigName={mySig} onSigChange={setMySig} onSign={handleSign} signing={signing} />
                <SignBlock name={counterName} role={c.counterparty_role} signed={theySigned} signedAt={c.counterparty_signed_at}
                  signature={c.counterparty_signature} canSign={!isInitiator && !theySigned && !!myId && !incomplete} mustMatch={!isInitiator ? myName : null} blocked={!isInitiator && !theySigned && incomplete}
                  sigName={mySig} onSigChange={setMySig} onSign={handleSign} signing={signing} />
                {signError && <Alert tone="bad">{signError}</Alert>}
                <SigningRecord signatures={signatures} termsHash={termsHash} />
              </div>
            </Section>
          )}

          <Section title={t("ctr.s_dates")}>
            {dates.length === 0 ? <p className="font-ui text-body-sm text-fg-3">{t("ctr.no_dates")}</p> : (
              <ul className="divide-y divide-line">
                {dates.map(([label, d]) => (
                  <li key={label} className="flex items-center justify-between gap-3 py-2">
                    <span className="flex items-center gap-2 font-ui text-body-sm text-fg-2"><Calendar size={14} aria-hidden className="text-fg-3" /> {label}</span>
                    <span className="font-ui text-body-sm font-semibold tabular-nums text-fg">{day(d, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>

      <Modal open={confirmCancel} onClose={() => setConfirmCancel(false)} size="sm" title={t("ctr.cancel_q")}
        footer={<>
          <Button variant="ghost" onClick={() => setConfirmCancel(false)}>{t("ctr.keep")}</Button>
          <Button variant="danger" onClick={handleCancel} disabled={cancelling}>{cancelling ? t("ctr.cancelling") : t("ctr.cancel")}</Button>
        </>}>
        <p className="font-ui text-body text-fg-2">{t("ctr.cancel_body")}</p>
      </Modal>
    </div>
  );
}
