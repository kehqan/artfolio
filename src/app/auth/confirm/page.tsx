"use client";
// The "confirm your email" link lands here with ?token_hash=… or ?code=…. Using it
// signs the person in; then we save what they told us at sign-up and
// take them to Home.
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { signInFromEmailLink } from "@/lib/supabase/email-link";
import { applyPendingProfile } from "@/lib/pending-profile";
import { takeRememberedNext } from "@/lib/next-path";
import { ButtonLink } from "@/components/ui";
import { AuthShell } from "@/components/auth/AuthShell";

export default function ConfirmPage() {
  const { t } = useT();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      await signInFromEmailLink(sb, "email");
      const { data: { user } } = await sb.auth.getUser();
      if (!user) { setFailed(true); return; }
      await applyPendingProfile(sb, user);
      router.replace(takeRememberedNext());
    })();
  }, [router]);

  if (failed) {
    return (
      <AuthShell title={t("cf.bad")} description={t("cf.bad_body")}>
        <ButtonLink href="/login" variant="primary" className="w-full">{t("au.sign_in")}</ButtonLink>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t("cf.wait")} description={t("cf.wait_body")}>
      <div className="h-2 overflow-hidden rounded-pill bg-sunken"><div className="h-full w-1/2 animate-pulse bg-mango" /></div>
    </AuthShell>
  );
}
