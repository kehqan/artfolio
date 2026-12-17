"use client";
import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input } from "@/components/ui";
import { AuthLink, AuthShell } from "@/components/auth/AuthShell";
import { Captcha, captchaOptions, captchaWaiting } from "@/components/auth/Captcha";
import { normEmail } from "@/lib/email-address";

export default function ForgotPasswordPage() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setSending(true); setError("");
    const { error } = await createClient().auth.resetPasswordForEmail(normEmail(email), {
      redirectTo: `${window.location.origin}/reset-password`, ...captchaOptions(captcha),
    });
    setTries(t => t + 1);
    setSending(false);
    // Too many tries is the only error worth showing: saying "no such account"
    // would tell anyone which emails are signed up.
    if (error && /rate limit|too many|seconds/i.test(error.message)) { setError(t("fp.rate")); return; }
    if (error && /fetch|network/i.test(error.message)) { setError(t("au.no_net")); return; }
    if (error) { setError(error.message); return; }
    setSent(true);
  }

  const back = <AuthLink href="/login">{t("au.back")}</AuthLink>;

  if (sent) return (
    <AuthShell title={t("fp.check")} footer={back}>
      <Alert tone="ok">
        {t("fp.sent", { email })}
      </Alert>
    </AuthShell>
  );

  return (
    <AuthShell title={t("fp.title")} description={t("fp.desc")} footer={back}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <Alert tone="bad">{error}</Alert>}
        <Field label={t("fp.email")}>
          {(p) => (
            <Input {...p} type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="you@example.com"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          )}
        </Field>
        <Captcha onToken={setCaptcha} resetKey={tries} />
        <Button type="submit" variant="primary" disabled={sending || captchaWaiting(captcha)} className="mt-2 w-full">
          {sending ? t("fp.sending") : t("fp.send")}
        </Button>
      </form>
    </AuthShell>
  );
}
