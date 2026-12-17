"use client";
// Frame for the privacy, terms and report pages: the public header and
// footer, a title, and a readable column.
import { type ReactNode, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Eyebrow, Heading, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { PublicFooter, PublicHeader, publicWrap } from "@/components/public/PublicChrome";

export function LegalPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: ReactNode; children: ReactNode }) {
  // Signed in (opened from Settings or an agreement): keep a way back into
  // the app instead of the sign-up header (round 2 testers got stuck here).
  const { t } = useT();
  const [signedIn, setSignedIn] = useState(false);
  const [fromApp, setFromApp] = useState(false);
  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => setSignedIn(!!data.session)).catch(() => {});
    try { setFromApp(new URL(document.referrer).origin === location.origin && history.length > 1); } catch { /* no referrer */ }
  }, []);
  const back = (
    <Button variant="secondary" onClick={() => { if (fromApp) history.back(); else location.href = "/dashboard"; }}>
      <ArrowLeft size={16} aria-hidden /> {t("legal.back")}
    </Button>
  );
  return (
    <div className="min-h-screen bg-page">
      <PublicHeader signedIn={signedIn} action={signedIn ? back : undefined} />
      <main className={cn(publicWrap, "py-12 sm:py-16")}>
        <div className="mx-auto flex max-w-[720px] flex-col gap-10">
          <header className="flex flex-col gap-3">
            <Eyebrow>{eyebrow}</Eyebrow>
            <Heading level={1} size="display">{title}</Heading>
            {intro && <div className="font-ui text-lead text-fg-2">{intro}</div>}
          </header>
          {children}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

/** One section: a heading and plain paragraphs or lists. */
export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-3 border-t-hair border-line pt-8">
      <Heading level={2} size="h3">{title}</Heading>
      <div className="flex flex-col gap-3 font-ui text-body text-fg-2 [&_a]:font-semibold [&_a]:text-fg [&_a]:underline [&_a]:decoration-line-strong [&_a]:underline-offset-4 [&_li]:pl-1 [&_strong]:text-fg [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

/** Shows the Czech or the English version of a page in the reader's language. */
export function ByLang({ cs, en }: { cs: ReactNode; en: ReactNode }) {
  const { locale } = useT();
  return <>{locale === "cs" ? cs : en}</>;
}
