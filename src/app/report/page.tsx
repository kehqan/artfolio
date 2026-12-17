"use client";
// Report a page or work: someone copied your art, something breaks the law,
// or it shares private details. The EU Digital Services Act asks for an easy
// way to tell us, a receipt, and a reasoned answer. Reports land in
// content_reports and are emailed to us (database/migrations/20261126_legal.sql).
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Card, Chip, Field, Input, Textarea } from "@/components/ui";
import { LegalPage, Section } from "@/components/legal/LegalPage";
import { OPERATOR } from "@/lib/legal";
import { useT } from "@/lib/i18n";

type Reason = "broken" | "copyright" | "illegal" | "personal" | "abuse" | "other";
// "broken" is stored as "other" (the database knows five reasons) with a tag in front of the details.
const REASONS: Reason[] = ["broken", "copyright", "illegal", "personal", "abuse", "other"];

export default function ReportPage() {
  const { t } = useT();
  const [reason, setReason] = useState<Reason | null>(null);
  const [url, setUrl] = useState("");
  const [details, setDetails] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mine, setMine] = useState(false);
  const [true_, setTrue] = useState(false);
  const [state, setState] = useState<"edit" | "busy" | "done">("edit");
  const [err, setErr] = useState("");

  useEffect(() => {
    // "Report" links on public pages pass the page they came from.
    const q = new URLSearchParams(window.location.search);
    const u = q.get("url");
    const r = q.get("reason");
    if (r && REASONS.includes(r as Reason)) setReason(r as Reason);
    if (u) setUrl(u);
    else if (document.referrer.startsWith(window.location.origin) && !document.referrer.includes("/report")) setUrl(document.referrer);
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (user?.email) setEmail(e => e || user.email!);
      const n = user?.user_metadata?.full_name;
      if (typeof n === "string") setName(v => v || n);
    });
  }, []);

  const hint = reason ? t(`rep.h_${reason}` as "rep.h_other") : undefined;
  const ready = reason && url.trim() && details.trim().length >= 10 && name.trim() && email.trim() && true_ && (reason !== "copyright" || mine);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setState("busy"); setErr("");
    const { error } = await createClient().rpc("report_content", {
      p_url: url.trim(), p_reason: reason === "broken" ? "other" : reason, p_details: reason === "broken" ? `[Something doesn't work] ${details.trim()}` : details.trim(), p_name: name.trim(), p_email: email.trim(),
      p_rights_holder: mine, p_good_faith: true_,
    });
    if (error) { setErr(error.hint === "rate_limited" ? error.message : error.message || t("rep.failed")); setState("edit"); return; }
    setState("done");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <LegalPage
      eyebrow={t("rep.eyebrow")}
      title={state === "done" ? t("rep.done_title") : t("rep.title")}
      intro={state === "done"
        ? t("rep.done_intro", { email })
        : t("rep.intro")}
    >
      {state === "done" ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" onClick={() => { setState("edit"); setDetails(""); setUrl(""); setReason(null); setMine(false); setTrue(false); }}>{t("rep.again")}</Button>
          <Link href="/" className="inline-flex h-10 items-center px-2 font-ui text-label font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ink">{t("rep.back")}</Link>
        </div>
      ) : (
        <Card padding="lg" className="flex flex-col gap-6">
          <form onSubmit={send} className="flex flex-col gap-6">
            {err && <Alert tone="bad">{err}</Alert>}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-ui text-label font-semibold text-fg">{t("rep.whats_wrong")}</legend>
              <div className="flex flex-wrap gap-2">
                {REASONS.map(r => <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>{t(`rep.r_${r}` as "rep.r_other")}</Chip>)}
              </div>
            </fieldset>

            <Field label={t("rep.link")} hint={t("rep.link_hint")}>
              {(p) => <Input {...p} type="url" required placeholder="https://artomango.com/…" value={url} onChange={e => setUrl(e.target.value)} />}
            </Field>

            <Field label={t("rep.know")} hint={hint ?? t("rep.know_hint")}>
              {(p) => <Textarea {...p} required rows={5} minLength={10} maxLength={4000} value={details} onChange={e => setDetails(e.target.value)} />}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("rep.name")}>
                {(p) => <Input {...p} required autoComplete="name" value={name} onChange={e => setName(e.target.value)} />}
              </Field>
              <Field label={t("rep.email")} hint={t("rep.email_hint")}>
                {(p) => <Input {...p} type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />}
              </Field>
            </div>

            <div className="flex flex-col gap-3">
              {reason === "copyright" && (
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" />
                  <span className="font-ui text-body-sm text-fg-2">{t("rep.mine")}</span>
                </label>
              )}
              <label className="flex cursor-pointer items-start gap-2.5">
                <input type="checkbox" checked={true_} onChange={e => setTrue(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-ink" />
                <span className="font-ui text-body-sm text-fg-2">{t("rep.true")}</span>
              </label>
            </div>

            <Button type="submit" variant="primary" disabled={!ready || state === "busy"} className="w-full sm:w-auto sm:self-start">
              {state === "busy" ? t("rep.sending") : t("rep.send")}
            </Button>
          </form>
        </Card>
      )}

      <Section id="next" title={t("rep.next")}>
        <ul>
          <li>{t("rep.n1")}</li>
          <li>{t("rep.n2")}</li>
          <li>{t("rep.n3a")} <Link href="/terms">{t("rep.n3_terms")}</Link> {t("rep.n3b")}</li>
          <li>{t("rep.n4")}</li>
        </ul>
        <p>
          {t("rep.write")} <a href={`mailto:${OPERATOR.email}?subject=Report`}>{OPERATOR.email}</a>. {t("rep.authorities")}
        </p>
      </Section>
    </LegalPage>
  );
}
