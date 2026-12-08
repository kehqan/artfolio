"use client";
// Notifications (canvas frame X-NOTIF). Only what works today: the two email
// switches in email_prefs (updates = someone needs you; news = new places
// near you). Phone notifications come with the app's push step.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ListSection, Switch } from "@/components/ui";
import { useT } from "@/lib/i18n";

export default function NotificationsPage() {
  const { t } = useT();
  const [updates, setUpdates] = useState<boolean | null>(null);
  const [news, setNews] = useState<boolean | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const sb = createClient();
    sb.rpc("my_email_updates").then(({ data, error: e }) => setUpdates(e ? null : data !== false));
    sb.rpc("my_email_news").then(({ data, error: e }) => setNews(e ? null : data !== false));
  }, []);

  async function flip(which: "updates" | "news", on: boolean) {
    setError(false);
    const setter = which === "updates" ? setUpdates : setNews;
    setter(on);
    const { error: e } = await createClient().rpc(which === "updates" ? "set_email_updates" : "set_email_news", { p_on: on });
    if (e) { setter(!on); setError(true); }
  }

  const row = (title: string, sub: string, value: boolean | null, which: "updates" | "news") => (
    <li className="flex min-h-[64px] items-center gap-3 border-b-hair border-line px-4 py-3 last:border-b-0">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-ui text-body font-semibold text-fg">{title}</span>
        <span className="font-ui text-body-sm text-fg-3">{sub}</span>
      </span>
      <Switch checked={!!value} disabled={value === null} onChange={v => flip(which, v)} label={title} />
    </li>
  );

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("me.n.title")}</h1>
        <p className="font-ui text-body text-fg-2">{t("me.n.line")}</p>
      </header>
      <ListSection title={t("me.n.email")}>
        {row(t("me.n.updates"), t("me.n.updates_sub"), updates, "updates")}
        {row(t("me.n.news"), t("me.n.news_sub"), news, "news")}
      </ListSection>
      {error && <p role="alert" className="font-ui text-body-sm text-bad">{t("pj.new_error")}</p>}
      <p className="px-1 font-ui text-body-sm text-fg-3">{t("me.n.phone")}</p>
    </div>
  );
}
