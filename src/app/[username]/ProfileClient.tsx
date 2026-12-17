"use client";
// The public page of an artist or a venue: their personal site, in the
// look they picked in "Your site". With ?preview=1 the editor sends the
// look it is showing, so the owner sees changes before saving.
import { Painting } from "@/components/brand/Painting";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MessageModal from "@/components/MessageModal";
import { BlockDialog } from "@/components/BlockDialog";
import { ButtonLink, Skeleton, cn } from "@/components/ui";
import { PublicHeader, formatPrice, publicWrap } from "@/components/public/PublicChrome";
import { Site } from "@/components/site/Site";
import { I18nProvider, LocaleOverride, useT } from "@/lib/i18n";
import { WorkDetail } from "@/components/site/WorkDetail";
import { type PreviewMessage, type SiteConfig, type SiteData, type SiteWork, isVenueRole, loadSiteData, siteOf } from "@/lib/site";

type MessageContext = { kind: "direct" } | { kind: "artwork"; aw: SiteWork };

// The page arrives already built from the server (page.tsx), so visitors see
// the site at once instead of a skeleton. The owner gets a fresh copy after
// load, so their own changes show straight away despite the CDN cache.
// The site speaks the artist's chosen language first (or, if they left it on
// "Visitor's language", each visitor's own); visitors switch with CZ | EN.
export default function ProfileClient({ username, initial }: { username: string; initial: SiteData | null }) {
  const lang = initial ? siteOf(initial.settings.site, initial.profile.role).lang : undefined;
  return <I18nProvider prefer={lang ?? undefined} visitor><Profile username={username} initial={initial} /></I18nProvider>;
}

function Profile({ username, initial }: { username: string; initial: SiteData | null }) {
  const { t, locale } = useT();
  const [data, setData] = useState<SiteData | null>(initial);
  const [site, setSite] = useState<SiteConfig | null>(initial ? siteOf(initial.settings.site, initial.profile.role) : null);
  const [notFound, setNotFound] = useState(!initial);
  const [selected, setSelected] = useState<SiteWork | null>(null);
  const [message, setMessage] = useState<MessageContext | null>(null);
  const [preview, setPreview] = useState(false);
  const router = useRouter();
  // A signed-in visitor (not the owner) can block this person.
  const [canBlock, setCanBlock] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [blocking, setBlocking] = useState(false);

  useEffect(() => {
    if (!username) return;
    // The database client loads after the page, in its own file.
    import("@/lib/supabase/client").then(async ({ createClient }) => {
      const sb = createClient();
      const { data: { session } } = await sb.auth.getSession();
      const ownerId = initial?.profile.id;
      if (session && ownerId && session.user.id !== ownerId) {
        setCanBlock(true);
        sb.from("user_blocks").select("blocked_id").eq("blocked_id", ownerId).maybeSingle()
          .then(({ data: b }) => setBlocked(!!b));
      }
      // Signed out, or someone else's page: the server copy is all we need.
      // A new name (renamed or just created) is looked up again as well.
      if (initial && session?.user.id !== initial.profile.id) return;
      loadSiteData(sb, { username }).then(d => {
        if (!d) { if (!initial) setNotFound(true); return; }
        setNotFound(false);
        setData(d);
        setSite(siteOf(d.settings.site, d.profile.role));
      });
    });
  }, [username, initial]);

  // Live preview from the editor (same origin only).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") !== "1") return;
    setPreview(true);
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== "site-preview") return;
      const m = e.data as PreviewMessage;
      setSite(m.site);
      setData(d => (d ? { ...d, settings: { ...d.settings, ...m.settings } } : d));
    };
    window.addEventListener("message", on);
    window.parent?.postMessage({ type: "site-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", on);
  }, []);

  if (notFound) {
    return (
      <div className="min-h-screen bg-page">
        <PublicHeader />
        <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 pb-24 pt-12 text-center">
          <Painting name="heron" eager sizes="208px" className="-mb-2 h-auto w-44 sm:w-52" />
          <h1 className="font-display text-h1 text-fg">{t("site.nf_title")}</h1>
          <p className="font-ui text-body text-fg-2">{t("site.nf_body", { name: username })}</p>
          <ButtonLink href="/explore" variant="secondary" className="mt-2">{t("site.nf_explore")}</ButtonLink>
        </main>
      </div>
    );
  }

  if (!data || !site) {
    return (
      <div className="min-h-screen bg-page" aria-busy>
        <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-24 sm:px-8">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-20 w-[min(560px,100%)]" />
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="aspect-square" />)}</div>
        </div>
      </div>
    );
  }

  const p = data.profile;
  const firstName = (p.full_name || "them").split(" ")[0];

  return (
    <>
      <LocaleOverrideIf on={preview} locale={site.lang ?? locale}>
      <Site data={data} site={site} preview={preview}
        // Visitors go to the work's own page (Main P2); the editor preview keeps the quick view.
        onOpenWork={w => (preview ? setSelected(w) : router.push(`/${encodeURIComponent(data.profile.username || username)}/${w.id}`))}
        onMessage={() => !preview && setMessage({ kind: "direct" })}
        onBlock={canBlock && !preview ? () => setBlocking(true) : undefined} blocked={blocked} />
      </LocaleOverrideIf>

      {canBlock && (
        <BlockDialog open={blocking} onClose={() => setBlocking(false)} otherId={p.id} name={p.full_name || t("site.this_person")}
          blocked={blocked} onDone={setBlocked} profileUrl={typeof window !== "undefined" ? window.location.href.split("?")[0] : null} />
      )}

      {selected && (
        <WorkDetail aw={selected} firstName={firstName} buyHost={data.buy?.[selected.id]} onClose={() => setSelected(null)}
          onMessage={() => { if (!preview) setMessage({ kind: "artwork", aw: selected }); setSelected(null); }} />
      )}

      <MessageModal
        isOpen={!!message}
        onClose={() => setMessage(null)}
        recipientId={p.id}
        recipientName={p.full_name}
        recipientAvatar={p.avatar_url || undefined}
        recipientRole={p.role || undefined}
        {...(message?.kind === "artwork"
          ? {
              contextType: "artwork_inquiry" as const,
              contextTitle: message.aw.title,
              contextId: message.aw.id,
              contextMeta: {
                label: t("msg.ctx_artwork"),
                image: message.aw.images?.[0],
                subtitle: [message.aw.year, message.aw.medium, formatPrice(message.aw.price, message.aw.currency)].filter(Boolean).join(" · "),
              },
            }
          : {
              contextType: "direct" as const,
              contextTitle: t("msg.to", { name: p.full_name || "" }),
              contextMeta: { label: isVenueRole(p.role) ? t("msg.label_venue") : t("msg.label_artist"), subtitle: p.location || "" },
            })}
      />
    </>
  );
}

/** The editor's preview shows the site in the language picked there, whatever the owner's app is in. */
function LocaleOverrideIf({ on, locale, children }: { on: boolean; locale: "cs" | "en"; children: React.ReactNode }) {
  return on ? <LocaleOverride locale={locale}>{children}</LocaleOverride> : <>{children}</>;
}
