"use client";
// The "Turn off these emails" link in every email lands here. It asks before
// turning anything off, because some mail apps open links on their own.
// Two choices: only the news (places looking for art), or every email.
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button } from "@/components/ui";
import { AuthLink, AuthShell } from "@/components/auth/AuthShell";

export default function EmailOffPage() {
  const { t } = useT();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"ask" | "busy" | "news" | "all" | "bad">("ask");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    setToken(t);
    if (!t) setState("bad");
  }, []);

  async function turnOff(what: "news" | "all") {
    if (!token) return;
    setState("busy");
    const { data, error } = await createClient().rpc(what === "news" ? "email_news_off" : "email_turn_off", { p_token: token });
    setState(!error && data ? what : "bad");
  }

  const footer = <AuthLink href="/dashboard/profile">{t("eo.settings")}</AuthLink>;

  if (state === "news") return (
    <AuthShell title={t("eo.news_off")} footer={footer}>
      <Alert tone="ok">{t("eo.news_off_body")}</Alert>
    </AuthShell>
  );

  if (state === "all") return (
    <AuthShell title={t("eo.all_off")} footer={footer}>
      <Alert tone="ok">{t("eo.all_off_body")}</Alert>
    </AuthShell>
  );

  if (state === "bad") return (
    <AuthShell title={t("eo.bad")} footer={footer}>
      <Alert tone="bad">{t("eo.bad_body")}</Alert>
    </AuthShell>
  );

  return (
    <AuthShell title={t("eo.title")} description={t("eo.desc")} footer={footer}>
      <div className="flex flex-col gap-3">
        <Button variant="secondary" onClick={() => turnOff("news")} disabled={state === "busy"} className="w-full">
          {t("eo.news")}
        </Button>
        <Button variant="primary" onClick={() => turnOff("all")} disabled={state === "busy"} className="w-full">
          {state === "busy" ? t("eo.busy") : t("eo.all")}
        </Button>
      </div>
    </AuthShell>
  );
}
