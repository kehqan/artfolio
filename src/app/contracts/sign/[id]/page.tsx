"use client";
// The page someone opens from a signing link. They may not have an account,
// so it stands on its own: what the agreement says, who wrote it, and a
// place to sign. Reading and signing go through token-checked database
// functions.
import { mediumText } from "@/lib/medium";
import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { MangoMark } from "@/components/brand/MangoMark";
import { AlertCircle, Check, CheckCircle2, Clock, Shield } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Wordmark } from "@/components/brand/Wordmark";
import { Alert, Badge, Button, Card, Input, Skeleton } from "@/components/ui";
import { track } from "@/lib/analytics";
import { useT, type Locale } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { formatDate, formatMoney } from "@/lib/format";
import { LangSwitch } from "@/components/public/BuyBar";

const TYPE_LABEL: Record<string, MessageKey> = {
  exhibition: "ctr.type_exhibition", collaboration: "ctr.type_collaboration", commission: "ctr.type_commission", general: "ctr.type_general",
};
const TRANSPORT: Record<string, MessageKey> = { artist: "ctr.tr_artist", venue: "ctr.tr_venue", shared: "ctr.tr_shared" };
const IP: Record<string, MessageKey> = { "50/50": "ctr.ip_5050", initiator: "ctr.ip_initiator", counterparty: "as.you", custom: "ctr.ip_custom" };
const DELIVERY: Record<string, MessageKey> = { pickup: "ctr.dl_pickup", shipping: "ctr.dl_shipping", digital: "ctr.dl_digital", venue: "ctr.dl_venue" };
const ROLE: Record<string, MessageKey> = { artist: "ctr.role_artist", venue: "ctr.role_venue", gallery: "ctr.role_venue", curator: "ctr.role_curator", collector: "ctr.role_collector" };
const day = (d: string | null | undefined, l: Locale) => d ? formatDate(d.length === 10 ? d : new Date(d), l) : null;
const money = (v: any, cur?: string | null) => v != null && v !== "" ? formatMoney(Number(v), cur || "CZK") : null;

function Shell({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  return (
    <div className="min-h-screen bg-page">
      <header className="border-b-hair border-line bg-surface">
        <div className="mx-auto flex h-header max-w-2xl items-center justify-between px-4">
          <Wordmark />
          <span className="flex items-center gap-3"><span className="hidden items-center gap-1.5 font-ui text-caption text-fg-3 sm:inline-flex"><Shield size={13} aria-hidden /> {t("sg.page")}</span><LangSwitch /></span>
        </div>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">{children}</main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <Card padding="lg"><h2 className="mb-3 font-display text-h3 text-fg">{title}</h2>{children}</Card>;
}
function Terms({ rows }: { rows: [string, React.ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== "");
  if (!shown.length) return null;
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
const Prose = ({ label, children }: { label?: string; children: React.ReactNode }) => (
  <div className="mt-3 border-t-hair border-line pt-3">
    {label && <p className="mb-1 font-ui text-label font-semibold text-fg">{label}</p>}
    <p className="whitespace-pre-wrap font-ui text-body leading-relaxed text-fg-2">{children}</p>
  </div>
);

export default function ExternalSignPage() {
  const { id } = useParams<{ id: string }>();
  const token = useSearchParams().get("t");

  const [contract,  setContract]  = useState<any>(null);
  const [artworks,  setArtworks]  = useState<any[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState("");
  const [sigName,   setSigName]   = useState("");
  const [agreed,    setAgreed]    = useState(false);
  const [signing,   setSigning]   = useState(false);
  const [done,      setDone]      = useState(false);
  const [signError, setSignError] = useState("");
  // People who sign through a link confirm their email with a 6-digit code first.
  const [codeTo,    setCodeTo]    = useState<string | null>(null);
  const [code,      setCode]      = useState("");
  const [resent,    setResent]    = useState(false);
  const { t, locale } = useT();

  // Contracts are no longer readable directly by anonymous visitors. The
  // page goes through two database functions that check the signing token
  // from the link (or that the signed-in user is the counterparty).
  useEffect(() => {
    if (!id) return;
    const sb = createClient();
    sb.rpc("get_contract_for_signing", { p_contract_id: id, p_token: token }).then(({ data, error: err }) => {
      const c = data as any;
      if (err || !c) { setError(t("sg.bad_link")); setLoading(false); return; }
      if (c.status === "signed") { setDone(true); setLoading(false); setContract(c); return; }
      if (c.status === "cancelled") { setError(t("sg.cancelled")); setLoading(false); return; }
      setContract(c);
      setArtworks(c.artworks || []);
      setLoading(false);
    });
  }, [id, token]);

  /** Email a code to the address on the agreement. Returns false when no code is needed. */
  async function sendCode(): Promise<boolean | null> {
    const { data, error: err } = await createClient().rpc("send_signing_code", { p_contract_id: id, p_token: token });
    // Not set up in the database yet: sign the old way.
    if (err?.code === "PGRST202") return false;
    if (err) { setSignError(err.hint === "rate_limited" ? t("sg.rate_limited") : err.hint === "sign_in" ? t("sg.sign_in") : err.hint === "own_contract" ? t("sg.own") : t("sg.code_failed")); return null; }
    const d = data as { needed: boolean; email?: string };
    if (!d?.needed) return false;
    setCodeTo(d.email || t("sg.your_email"));
    return true;
  }

  async function handleSign() {
    if (!sigName.trim() || !agreed || signing) return;
    setSigning(true);
    setSignError("");
    if (!codeTo) {
      const needed = await sendCode();
      if (needed !== false) { setSigning(false); return; }
    } else if (!/^\d{6}$/.test(code.trim())) {
      setSigning(false);
      setSignError(t("sg.enter_code"));
      return;
    }
    const sb = createClient();
    const { data, error: err } = await sb.rpc("sign_contract_as_counterparty", {
      p_contract_id: id, p_token: token, p_signature: sigName.trim(),
      ...(codeTo ? { p_code: code.trim() } : {}),
    });
    setSigning(false);
    if (err?.hint === "code_needed") { setSigning(true); await sendCode(); setSigning(false); return; }
    if ((data as any)?.error) { setSignError((data as any).error); return; }
    // Someone with an Artomango account signs from their account; the sender never signs for the other side.
    if (err?.hint === "sign_in" || err?.hint === "own_contract") { setSignError(err.message); return; }
    if (err || !data) {
      // Signed on an earlier tap whose answer got lost (bad signal)? Then it's done.
      if (err?.message?.includes("already signed") || err?.code === "23505") {
        const { data: now } = await sb.rpc("get_contract_for_signing", { p_contract_id: id, p_token: token });
        if (now) { setContract(now); setDone(true); return; }
      }
      setSignError(/fetch|network/i.test(err?.message || "")
        ? t("ctr.err_net")
        : t("sg.not_recorded"));
      return;
    }
    setContract(data);
    setDone(true);
    track("agreement_signed", { via: "link", done: !!(data as { executed_at?: string | null })?.executed_at });
  }

  async function resendCode() {
    setSignError(""); setResent(false);
    if (await sendCode()) setResent(true);
  }

  if (loading) return <Shell><Skeleton className="h-10 w-2/3 rounded-control" /><Skeleton className="h-48 rounded-card" /><Skeleton className="h-64 rounded-card" /></Shell>;

  if (error) return (
    <Shell>
      <Card padding="lg" className="text-center">
        <AlertCircle size={28} aria-hidden className="mx-auto mb-3 text-fg-3" />
        <h1 className="font-display text-h2 text-fg">{t("sg.link_broken")}</h1>
        <p className="mt-2 font-ui text-body text-fg-2">{error} {t("sg.ask_new")}</p>
      </Card>
    </Shell>
  );

  if (done) {
    const both = contract?.status === "signed";
    return (
      <Shell>
        <Card padding="lg" className="text-center">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full border-outline border-ink bg-mango text-on-mango"><Check size={26} strokeWidth={3} aria-hidden /></span>
          <h1 className="font-display text-h2 text-fg">{both ? t("sg.both") : t("sg.yours_in")}</h1>
          <p className="mx-auto mt-2 max-w-md font-ui text-body text-fg-2">
            {both
              ? t("sg.complete")
              : t("sg.now_they", { name: contract?.initiator_name || t("ctr.other_side") })}
          </p>
          {contract?.terms_hash && (
            <p className="mt-4 break-all font-ui text-caption text-fg-3">
              {contract.reference_number ? t("sg.reference", { ref: contract.reference_number }) : ""}{t("sg.fingerprint", { hash: contract.terms_hash })}
            </p>
          )}
        </Card>
        <p className="text-center font-ui text-caption text-fg-3">{t("sg.made_with")} <a href="/" className="inline-flex items-center gap-1 align-middle font-semibold text-fg-2 hover:text-fg"><MangoMark size={14} />Artomango</a>{t("sg.made_tail")}</p>
      </Shell>
    );
  }

  if (!contract) return null;
  const c = contract;
  const alreadySigned = !!c.counterparty_signed_at;
  const canSubmit = !!sigName.trim() && agreed && !signing;

  return (
    <Shell>
      <div>
        <p className="font-ui text-label font-semibold text-fg-3">{t(TYPE_LABEL[c.contract_type] || "ctr.type_any")}</p>
        <h1 className="mt-1 font-display text-h1 text-fg">{c.title}</h1>
        <p className="mt-2 font-ui text-body text-fg-2">
          {t("sg.sent_you", { name: c.initiator_name })}
        </p>
      </div>

      <Section title={t("ctr.s_between")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { name: c.initiator_name, role: c.initiator_role, email: c.initiator_email, signed: !!c.initiator_signed_at },
            { name: c.counterparty_name, role: c.counterparty_role, email: c.counterparty_email, signed: alreadySigned, you: true },
          ].map((p, i) => (
            <div key={i} className="flex flex-col gap-0.5 rounded-control border-hair border-line px-3 py-2.5">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-ui text-label font-semibold text-fg">{p.name}{p.you ? ` ${t("ctr.you")}` : ""}</span>
                {p.signed ? <Badge tone="ok"><CheckCircle2 size={12} aria-hidden /> {t("ctr.signed")}</Badge> : <Badge tone="neutral"><Clock size={12} aria-hidden /> {t("ctr.not_yet")}</Badge>}
              </span>
              <span className="font-ui text-caption text-fg-3">{ROLE[p.role] ? t(ROLE[p.role]) : p.role}</span>
              {p.email && <span className="truncate font-ui text-caption text-fg-3">{p.email}</span>}
            </div>
          ))}
        </div>
      </Section>

      <Section title={t("sg.terms")}>
        {c.description && <p className="mb-2 whitespace-pre-wrap font-ui text-body leading-relaxed text-fg-2">{c.description}</p>}
        <Terms rows={[
          [t("ctr.d_starts"), day(c.start_date, locale)], [t("ctr.d_ends"), day(c.end_date, locale)], [t("ctr.venue_place"), c.venue_name], [t("ctr.address"), c.venue_address],
          ...(c.contract_type === "exhibition" ? [
            [t("ctr.venue_share"), c.commission_pct != null ? `${c.commission_pct} %` : null],
            [t("ctr.transport"), TRANSPORT[c.transport_by] ? t(TRANSPORT[c.transport_by]) : c.transport_by],
            [t("ctr.insurance"), c.artwork_insurance ? `${t("ctr.insured")}${c.insurance_value ? `, ${money(c.insurance_value)}` : ""}` : t("ctr.not_included")],
            [t("ctr.d_hanging"), day(c.installation_date, locale)], [t("ctr.d_opening"), day(c.opening_event_date, locale)],
            [t("ctr.d_taking_down"), day(c.deinstallation_date, locale)], [t("ctr.d_back_by"), day(c.unsold_return_by, locale)],
          ] as [string, React.ReactNode][] : []),
          ...(c.contract_type === "collaboration" ? [
            [t("ctr.who_owns"), IP[c.ip_split] ? t(IP[c.ip_split]) : c.ip_split], [t("ctr.money_split"), c.revenue_split], [t("ctr.credit"), c.credit_line],
          ] as [string, React.ReactNode][] : []),
          ...(c.contract_type === "commission" ? [
            [t("ctr.fee"), money(c.commission_fee)],
            [t("ctr.deposit"), c.deposit_pct != null ? `${c.deposit_pct} %${c.commission_fee ? `, ${money(Math.round(c.commission_fee * c.deposit_pct / 100))}` : ""}` : null],
            [t("ctr.d_deposit_due"), day(c.deposit_due_date, locale)], [t("ctr.d_rest_due"), day(c.final_payment_date, locale)],
            [t("ctr.rounds"), c.revision_rounds], [t("ctr.delivery"), DELIVERY[c.delivery_method] ? t(DELIVERY[c.delivery_method]) : c.delivery_method],
          ] as [string, React.ReactNode][] : []),
        ]} />
        {c.contract_type === "collaboration" && c.deliverables && <Prose label={t("ctr.who_delivers")}>{c.deliverables}</Prose>}
        {c.contract_type === "commission" && c.artwork_specs && <Prose label={t("ctr.the_work")}>{c.artwork_specs}</Prose>}
        {c.contract_type === "general" && c.agreed_terms && <Prose label={t("sg.agreed")}>{c.agreed_terms}</Prose>}
        {c.special_conditions && <Prose label={t("ctr.s_extra")}>{c.special_conditions}</Prose>}
      </Section>

      {artworks.length > 0 && (
        <Section title={t("ctr.s_works", { n: artworks.length })}>
          <ul className="divide-y divide-line">
            {artworks.map((aw: any) => (
              <li key={aw.id} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="font-ui text-body-sm font-semibold text-fg">{aw.title}</span>
                <span className="text-right font-ui text-caption text-fg-3">{[mediumText(aw.medium, locale), aw.price ? money(aw.price, aw.currency) : null].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {alreadySigned ? (
        <Alert tone="ok">{t("sg.already", { name: c.counterparty_signature })}</Alert>
      ) : (
        <Card padding="lg" className="border-ink shadow-hard-2">
          <h2 className="font-display text-h3 text-fg">{t("ctr.sign")}</h2>
          {c.initiator_signed_at
            ? <p className="mt-1 font-ui text-body-sm text-fg-2">{t("sg.they_signed", { name: c.initiator_name })} <span className="font-serif italic text-fg">{c.initiator_signature}</span>.</p>
            : <p className="mt-1 font-ui text-body-sm text-fg-2">{t("sg.not_signed", { name: c.initiator_name })}</p>}
          <div className="mt-4 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg">{t("sg.type_name")}</span>
              <Input value={sigName} onChange={e => setSigName(e.target.value)} placeholder={t("ctr.your_name")} className="font-serif text-lead italic" />
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" />
              <span className="font-ui text-body-sm text-fg-2">
                {t("sg.agree")}
              </span>
            </label>
            {codeTo && (
              <div className="flex flex-col gap-2 rounded-control border-hair border-line bg-sunken p-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-ui text-label font-semibold text-fg">{t("sg.code_label")}</span>
                  <span className="font-ui text-body-sm text-fg-2">{t("sg.code_sent", { email: codeTo })}</span>
                  <Input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputMode="numeric" autoComplete="one-time-code" placeholder="123456" aria-label={t("sg.code_aria")}
                    className="font-ui text-lead tracking-[0.3em] tabular-nums" />
                </label>
                <button type="button" onClick={resendCode} className="self-start font-ui text-caption font-semibold text-fg-2 underline underline-offset-4 hover:text-fg">
                  {resent ? t("sg.resent") : t("sg.resend")}
                </button>
              </div>
            )}
            {signError && <Alert tone="bad">{signError}</Alert>}
            {signError === t("sg.sign_in") && (
              <a href={`/login?next=${encodeURIComponent(`/dashboard/contracts/${id}`)}`} className="self-start font-ui text-body-sm font-semibold text-fg underline underline-offset-4">
                {t("sg.sign_in_link")}
              </a>
            )}
            <Button variant="primary" onClick={handleSign} disabled={!canSubmit || (!!codeTo && code.length !== 6)} className="w-full">
              <Check size={16} aria-hidden /> {signing ? t("sg.moment") : t("sg.sign")}
            </Button>
            <p className="flex items-start gap-1.5 font-ui text-caption text-fg-3">
              <Shield size={13} aria-hidden className="mt-0.5 shrink-0" />
              {t("sg.recorded")}
            </p>
            {c.terms_hash && <p className="break-all font-ui text-caption text-fg-3">{t("sg.fp", { hash: c.terms_hash })}</p>}
          </div>
        </Card>
      )}

      <p className="text-center font-ui text-caption text-fg-3">{t("sg.made_with")} <a href="/" className="inline-flex items-center gap-1 align-middle font-semibold text-fg-2 hover:text-fg"><MangoMark size={14} />Artomango</a>{t("sg.made_tail")}</p>
    </Shell>
  );
}
