"use client";
import { mediumText } from "@/lib/medium";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowRightLeft, BadgeDollarSign, Gift, Landmark, PenTool, Printer, Repeat, Scale, ShieldCheck, Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Avatar, Badge, Button, ButtonLink, EmptyState, Eyebrow, Heading, Skeleton } from "@/components/ui";
import type { BadgeTone } from "@/components/ui";
import { Wordmark } from "@/components/brand/Wordmark";
import { Mat } from "@/components/public/PublicChrome";
import { QrCode } from "@/components/labels/QrCode";
import { useT, type Locale } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { formatDate, formatSize } from "@/lib/format";

type Artist = { id: string; full_name: string; username?: string; location?: string; avatar_url?: string };
type Artwork = {
  id: string; title: string; medium?: string; year?: number;
  description?: string; status: string; images?: string[];
  width_cm?: number; height_cm?: number; depth_cm?: number;
  framed?: boolean; editions?: number;
  certificate_id?: string; authentication_status?: string;
  authenticated_by?: string; authentication_date?: string;
  authentication_notes?: string;
  created_at: string; user_id: string;
  artist?: Artist;
};
type ProvenanceEntry = {
  id: string; event_type: string; owner_name?: string;
  is_anonymous?: boolean; date?: string; location?: string; notes?: string;
};
type Exhibition = { id: string; title: string; venue?: string; gallery_name?: string; start_date?: string; end_date?: string };

// Same vocabulary and icons as the dashboard passport
const EVENTS: Record<string, { label: MessageKey; icon: LucideIcon }> = {
  created: { label: "pp.ev_created", icon: PenTool },
  sold: { label: "pp.ev_sold", icon: BadgeDollarSign },
  transferred: { label: "pp.ev_transferred", icon: ArrowRightLeft },
  exhibited: { label: "pp.ev_exhibited", icon: Landmark },
  restored: { label: "pp.ev_restored", icon: Wrench },
  appraised: { label: "pp.ev_appraised", icon: Scale },
  donated: { label: "pp.ev_donated", icon: Gift },
  loaned: { label: "pp.ev_loaned", icon: Repeat },
};
const AUTH: Record<string, { label: MessageKey; tone: BadgeTone }> = {
  original: { label: "pp.au_original", tone: "ok" },
  limited_edition: { label: "pp.au_limited_edition", tone: "warn" },
  reproduction: { label: "pp.au_reproduction", tone: "neutral" },
  pending: { label: "pp.au_pending", tone: "neutral" },
};

function fmtIn(locale: Locale) {
  return (d?: string | null) => d ? formatDate(d, locale) || d : "";
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-ui text-caption font-semibold uppercase tracking-eyebrow text-fg-3">{label}</dt>
      <dd className="font-ui text-body text-fg">{children}</dd>
    </div>
  );
}

export default function ArtworkPassportPage() {
  const params = useParams<{ id: string }>();
  const artworkId = params?.id;

  const [artwork, setArtwork] = useState<Artwork | null>(null);
  const [artist, setArtist] = useState<Artist | null>(null);
  const [provenance, setProvenance] = useState<ProvenanceEntry[]>([]);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const { t, tn, locale } = useT();
  const fmt = fmtIn(locale);

  useEffect(() => {
    if (!artworkId) return;
    setQrUrl(window.location.origin + window.location.pathname);
    fetch(`/api/artworks/${artworkId}/passport`)
      .then(r => r.json())
      .then(data => {
        if (data.error) { setError(data.error); setLoading(false); return; }
        const { artist: ar, ...aw } = data.artwork;
        setArtwork(aw);
        setArtist(ar ?? null);
        setProvenance(data.provenance || []);
        setExhibitions(data.exhibitions || []);
        setLoading(false);
      })
      .catch(() => { setError(t("pp.load_failed")); setLoading(false); });
  }, [artworkId]);

  const header = (
    <header className="border-b-hair border-line bg-surface print:hidden">
      <div className="mx-auto flex h-header max-w-[920px] items-center justify-between gap-4 px-4 sm:px-6">
        <Wordmark />
        {artwork && (
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer size={15} aria-hidden /> {t("pp.print")}
          </Button>
        )}
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-page">
        {header}
        <div className="mx-auto flex max-w-[920px] flex-col gap-6 px-4 py-10 sm:px-6" aria-busy>
          <Skeleton className="h-8 w-72" />
          <Skeleton className="aspect-[4/3] w-full rounded-card" />
          <Skeleton className="h-24 w-full rounded-card" />
        </div>
      </div>
    );
  }

  if (error || !artwork) {
    return (
      <div className="min-h-screen bg-page">
        {header}
        <div className="mx-auto max-w-[920px] px-4 py-20 sm:px-6">
          <EmptyState
            title={t("pp.not_found")}
            description={t("pp.not_found_body")}
            action={<ButtonLink href="/explore" variant="secondary">{t("pp.explore")}</ButtonLink>}
          />
        </div>
      </div>
    );
  }

  const auth = AUTH[artwork.authentication_status || "pending"] || AUTH.pending;
  const isAuthenticated = !!artwork.authentication_status && artwork.authentication_status !== "pending";
  const dims = formatSize(artwork.width_cm, artwork.height_cm, artwork.depth_cm, locale);
  const ownerEntry = [...provenance].reverse().find(p => p.owner_name && !p.is_anonymous);
  const lastOwnerChange = [...provenance].reverse().find(p => ["sold", "transferred", "donated"].includes(p.event_type));
  const owner = lastOwnerChange?.is_anonymous ? t("pp.private") : ownerEntry?.owner_name || artist?.full_name || "";
  const images = (artwork.images || []).filter(Boolean);

  return (
    <div className="min-h-screen bg-page text-fg print:bg-surface">
      {header}

      <main className="mx-auto max-w-[920px] px-4 py-8 sm:px-6 lg:py-12 print:p-0">
        <article className="overflow-hidden rounded-card border-hair border-line bg-surface print:rounded-none">
          {/* ── Title block ── */}
          <div className="flex flex-col gap-5 border-b-hair border-line p-6 sm:flex-row sm:items-start sm:justify-between sm:p-8">
            <div className="flex min-w-0 flex-col gap-3">
              <Eyebrow>{t("pp.eyebrow")}</Eyebrow>
              <Heading level={1} size="h1">{artwork.title}</Heading>
              {artist && (
                <Link href={artist.username ? `/${artist.username}` : "/explore"} className="inline-flex items-center gap-2.5 self-start rounded-pill pr-2 hover:bg-sunken">
                  <Avatar name={artist.full_name || t("pp.artist")} src={artist.avatar_url} size="sm" />
                  <span className="font-ui text-body font-semibold text-fg">{artist.full_name}</span>
                  {artist.location && <span className="font-ui text-body-sm text-fg-3">{artist.location}</span>}
                </Link>
              )}
            </div>
            <Badge tone={auth.tone} className="self-start">
              {isAuthenticated && <ShieldCheck size={13} aria-hidden />} {t(auth.label)}
            </Badge>
          </div>

          {/* ── Image ── */}
          {images.length > 0 && (
            <div className="border-b-hair border-line">
              <Mat src={images[0]} alt={artwork.title} className="aspect-[4/3] w-full sm:aspect-[16/10]" pad="p-6" />
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-t-hair border-line p-3 print:hidden">
                  {images.slice(1).map((src, i) => (
                    <Mat key={src + i} src={src} alt={t("pp.view", { title: artwork.title, n: i + 2 })} className="h-20 w-20 shrink-0 rounded-control" pad="p-1" />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Facts ── */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-b-hair border-line p-6 sm:grid-cols-4 sm:p-8">
            <Fact label={t("pp.year")}>{artwork.year || t("pp.not_given")}</Fact>
            <Fact label={t("pp.medium")}>{mediumText(artwork.medium, locale) || t("pp.not_given")}</Fact>
            <Fact label={t("pp.size")}>{dims || t("pp.not_given")}</Fact>
            {artwork.editions ? <Fact label={t("pp.edition")}>{artwork.editions}</Fact> : <Fact label={t("pp.framed")}>{artwork.framed ? t("pp.yes") : t("pp.no")}</Fact>}
            {owner && <Fact label={t("pp.owner")}>{owner}</Fact>}
            <Fact label={t("pp.records")}>{tn("pp.entries", provenance.length)}</Fact>
          </dl>

          {artwork.description && (
            <div className="border-b-hair border-line p-6 sm:p-8">
              <p className="max-w-[65ch] whitespace-pre-line font-ui text-body text-fg-2">{artwork.description}</p>
            </div>
          )}

          {/* ── Provenance ── */}
          <section className="border-b-hair border-line p-6 sm:p-8" aria-labelledby="prov-h">
            <Heading level={2} size="h3" id="prov-h" className="mb-5">{t("pp.provenance")}</Heading>
            {provenance.length === 0 ? (
              <p className="font-ui text-body-sm text-fg-3">{t("pp.no_history")}</p>
            ) : (
              <ol className="relative flex flex-col gap-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line">
                {provenance.map(p => {
                  const ev = EVENTS[p.event_type] || { label: p.event_type, icon: PenTool };
                  const Icon = ev.icon;
                  const who = p.is_anonymous ? t("pp.private") : p.owner_name;
                  return (
                    <li key={p.id} className="relative flex gap-4">
                      <span className="z-[1] grid h-8 w-8 shrink-0 place-items-center rounded-pill border-hair border-line bg-surface text-fg-2">
                        <Icon size={15} aria-hidden />
                      </span>
                      <div className="flex min-w-0 flex-col gap-0.5 pt-1">
                        <span className="font-ui text-body font-semibold text-fg">
                          {t(ev.label)}{who ? <span className="font-normal text-fg-2"> · {who}</span> : null}
                        </span>
                        <span className="font-ui text-body-sm text-fg-3">{[fmt(p.date), p.location].filter(Boolean).join(" · ") || t("pp.no_date")}</span>
                        {p.notes && <p className="font-ui text-body-sm text-fg-2">{p.notes}</p>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* ── Exhibitions ── */}
          {exhibitions.length > 0 && (
            <section className="border-b-hair border-line p-6 sm:p-8" aria-labelledby="ex-h">
              <Heading level={2} size="h3" id="ex-h" className="mb-4">{t("pp.exhibited")}</Heading>
              <ul className="flex flex-col gap-3">
                {exhibitions.map(ex => (
                  <li key={ex.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <span className="font-ui text-body font-semibold text-fg">
                      {ex.title}{(ex.gallery_name || ex.venue) && <span className="font-normal text-fg-2"> · {ex.gallery_name || ex.venue}</span>}
                    </span>
                    <span className="font-ui text-body-sm tabular-nums text-fg-3">{[fmt(ex.start_date), fmt(ex.end_date)].filter(Boolean).join(" – ")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* ── Certificate ── */}
          <div className="grid gap-6 bg-page p-6 sm:grid-cols-[1fr_auto] sm:items-end sm:p-8 print:bg-surface">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="font-ui text-caption font-semibold uppercase tracking-eyebrow text-fg-3">{t("pp.cert_id")}</span>
                <code className="self-start rounded-control bg-sunken px-3 py-1.5 font-code text-body-sm text-fg">{artwork.certificate_id || t("pp.not_issued")}</code>
              </div>
              {artwork.authenticated_by ? (
                <p className="font-ui text-body-sm text-fg-2">
                  {t("pp.auth_by", { who: artwork.authenticated_by })}
                  {artwork.authentication_date && t("pp.auth_on", { date: fmt(artwork.authentication_date) })}.
                </p>
              ) : (
                <p className="font-ui text-body-sm text-fg-3">{t("pp.no_auth")}</p>
              )}
              {artwork.authentication_notes && <p className="max-w-[60ch] font-ui text-body-sm text-fg-2">{artwork.authentication_notes}</p>}
            </div>
            {qrUrl && (
              <div className="flex flex-col items-start gap-1.5 sm:items-end">
                <div className="h-24 w-24 overflow-hidden rounded-control border-hair border-line bg-surface">
                  <QrCode value={qrUrl} title={t("pp.qr_title")} margin={2} className="block h-full w-full" />
                </div>
                <span className="font-ui text-caption text-fg-3">{t("pp.scan")}</span>
              </div>
            )}
          </div>
        </article>

        <p className="mt-6 text-center font-ui text-caption text-fg-3 print:hidden">
          {t("pp.issued")}
        </p>
      </main>
    </div>
  );
}
