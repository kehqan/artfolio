"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { signInFromEmailLink } from "@/lib/supabase/email-link";
import { Alert, Button, ButtonLink, Field, PasswordInput } from "@/components/ui";
import { AuthLink, AuthShell } from "@/components/auth/AuthShell";

// The email link lands here (?token_hash=… or ?code=…); it signs the person in
// so they can set a new password. The link works once (Supabase), and signing
// in with the new password ends the other sessions' refresh.
export default function ResetPasswordPage() {
  const { t } = useT();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const ok = await signInFromEmailLink(createClient(), "recovery");
      if (!ok) { setLinkError(t("rp.invalid")); return; }
      setReady(true);
    })();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) { setError(t("rp.short")); return; }
    if (password !== confirm) { setError(t("rp.mismatch")); return; }
    if (saving) return;
    setSaving(true);
    const { error } = await createClient().auth.updateUser({ password });
    setSaving(false);
    if (error) {
      setError(/same/i.test(error.message) ? t("rp.same")
        : /fetch|network/i.test(error.message) ? t("au.no_net")
        : /session|jwt|expired/i.test(error.message) ? t("rp.slow")
        : error.message);
      return;
    }
    router.push("/dashboard");
  }

  const back = <AuthLink href="/login">{t("au.back")}</AuthLink>;

  if (linkError) return (
    <AuthShell title={t("rp.expired")} footer={back}>
      <div className="flex flex-col gap-4">
        <Alert tone="warn">{linkError}</Alert>
        <ButtonLink href="/forgot-password" variant="primary" className="w-full">{t("rp.new_link")}</ButtonLink>
      </div>
    </AuthShell>
  );

  if (!ready) return <AuthShell title={t("rp.checking")}><p className="font-ui text-body text-fg-3">{t("rp.moment")}</p></AuthShell>;

  return (
    <AuthShell title={t("rp.title")} description={t("rp.short")} footer={back}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <Alert tone="bad">{error}</Alert>}
        <Field label={t("rp.new")}>
          {(p) => <PasswordInput {...p} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label={t("rp.repeat")}>
          {(p) => <PasswordInput {...p} required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" disabled={saving} className="mt-2 w-full">
          {saving ? t("rp.saving") : t("rp.save")}
        </Button>
      </form>
    </AuthShell>
  );
}
