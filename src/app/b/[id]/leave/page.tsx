"use client";
// "You're leaving Artomango": shown before a Buy link that goes to a site we
// don't know (b/[id]/route.ts). It names the site in big letters and only
// continues if that site really is the one the artist saved for this work.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { LangSwitch } from "@/components/public/BuyBar";
import { createClient } from "@/lib/supabase/client";
import { I18nProvider, useT } from "@/lib/i18n";
import { safePath } from "@/lib/next-path";
import { ButtonLink } from "@/components/ui";

const bare = (h: string) => h.toLowerCase().replace(/^www\./, "");

export default function LeavePage() {
  return <I18nProvider><Leave /></I18nProvider>;
}

function Leave() {
  const { id } = useParams<{ id: string }>();
  const { t } = useT();
  const [to, setTo] = useState<URL | null | undefined>(undefined);
  const [back, setBack] = useState("/explore");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const b = q.get("back") || "";
    if (safePath(b)) setBack(b);
    let u: URL | null = null;
    try { u = new URL(q.get("to") || ""); } catch { u = null; }
    if (!u || u.protocol !== "https:") { setTo(null); return; }
    // Only the site the artist saved for this work.
    createClient().rpc("buy_links_for", { p_artwork_ids: [id] }).then(({ data }) => {
      const row = (data as { artwork_id: string; host: string }[] | null)?.[0];
      setTo(row && bare(row.host) === bare(u!.hostname) ? u : null);
    });
  }, [id]);

  return (
    <main className="flex min-h-screen flex-col bg-page">
      <header className="flex items-center justify-between px-5 py-4">
        <Wordmark />
        <LangSwitch />
      </header>
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-5 pb-16">
        {to === undefined ? null : to === null ? (
          <>
            <h1 className="font-display text-h2 font-bold text-fg">{t("leave.gone_title")}</h1>
            <p className="font-ui text-body text-fg-2">{t("leave.gone_body")}</p>
            <ButtonLink variant="primary" href={back} className="w-full"><ArrowLeft size={16} aria-hidden /> {t("leave.back")}</ButtonLink>
          </>
        ) : (
          <>
            <p className="font-ui text-label font-semibold uppercase tracking-wide text-fg-3">{t("leave.kicker")}</p>
            <h1 className="break-words font-display text-h1 font-bold leading-none text-fg">{bare(to.hostname)}</h1>
            <p className="font-ui text-body text-fg-2">{t("leave.body")}</p>
            <div className="flex flex-col gap-2">
              <ButtonLink variant="primary" href={to.toString()} rel="noopener noreferrer" className="w-full">
                {t("leave.go", { host: bare(to.hostname) })} <ExternalLink size={16} aria-hidden />
              </ButtonLink>
              <ButtonLink variant="ghost" href={back} className="w-full"><ArrowLeft size={16} aria-hidden /> {t("leave.back")}</ButtonLink>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
