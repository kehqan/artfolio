"use client";
import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ScanStats } from "@/components/labels/ScanStats";
import { BuyLinkCard } from "@/components/buy/BuyLinkCard";
import { createClient } from "@/lib/supabase/client";
import { loadPrivate, savePrivate } from "@/lib/artwork-private";
import {
  ArrowLeft, BadgeCheck, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, Copy,
  ExternalLink, ImageIcon, MapPin, MoreHorizontal, Share, Shield, Tags, X,
} from "lucide-react";
import { Badge, Button, ButtonLink, EmptyState, Menu, Sheet, Skeleton, buttonClasses, cn } from "@/components/ui";
import { Gallery } from "@/components/public/Gallery";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import { SaleFlow } from "@/app/dashboard/sales/SaleFlow";
import { toStageKey, formatPrice } from "@/lib/artwork-stage";
import { isSold, missingForWall } from "@/lib/places";
import { asDate, localDay } from "@/lib/dates";

const ART_TYPE_LABEL: Record<string, string> = {
  physical: "Physical",
  digital: "Digital",
  print: "Print / edition",
  mixed: "Mixed media",
};

const AUTH_CFG: Record<string, { label: string; tone: "ok" | "warn" | "neutral" }> = {
  original:        { label: "Original work",   tone: "ok" },
  limited_edition: { label: "Limited edition", tone: "warn" },
  reproduction:    { label: "Reproduction",    tone: "neutral" },
  pending:         { label: "Not yet set",     tone: "neutral" },
};

const SALE_LABELS: Record<string, string> = {
  direct:           "Direct purchase",
  inquiry:          "Inquiry only",
  price_on_request: "Price on request",
  auction:          "Auction",
  not_for_sale:     "Not for sale",
};

// ── Label / value row ──────────────────────────────────────────────
function InfoRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b-hair border-line py-2.5 last:border-b-0">
      <dt className="shrink-0 font-ui text-label text-fg-3">{label}</dt>
      <dd className={cn("text-right font-ui text-body-sm font-medium text-fg", mono && "tabular-nums")}>{value}</dd>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
export default function ArtworkDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [artwork,    setArtwork]    = useState<any>(null);
  const [moodboards, setMoodboards] = useState<any[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [lightbox,   setLightbox]   = useState<number | null>(null);
  const [activeImg,  setActiveImg]  = useState(0);
  const [onShow,     setOnShow]     = useState<{ venue: string; until: string | null; contract: string } | null>(null);
  const [sheet,      setSheet]      = useState<null | "sell" | "share">(null);
  const [recording,  setRecording]  = useState(false);
  const [username,   setUsername]   = useState<string | null>(null);
  const { t, locale } = useT();
  const { later, toast } = useJourney();

  useEffect(() => { load(); }, [id]);

  // Signed into a show through a deal: say where it hangs.
  useEffect(() => {
    const sb = createClient();
    sb.from("deals").select("contract_id").eq("status", "signed").contains("artwork_ids", [id]).not("contract_id", "is", null)
      .order("updated_at", { ascending: false }).limit(1).then(async ({ data }) => {
        const cid = data?.[0]?.contract_id;
        if (!cid) return;
        const { data: c } = await sb.from("contracts").select("venue_name,end_date").eq("id", cid).single();
        if (!c || (c.end_date && c.end_date < localDay())) return;
        setOnShow({ venue: c.venue_name || "a venue", until: c.end_date, contract: cid });
      });
  }, [id]);

  async function load() {
    const sb = createClient();
    const { data } = await sb.from("artworks").select("*").eq("id", id).single();
    if (data?.user_id) sb.from("profiles").select("username").eq("id", data.user_id).single().then(({ data: p }) => setUsername(p?.username || null));
    // Private notes, costs and the digital file live in their own, owner-only table.
    setArtwork(data ? { ...data, ...(await loadPrivate(sb, id, data)) } : data);

    // Load linked moodboards if any
    if (data?.linked_moodboard_ids?.length) {
      const { data: mb } = await sb
        .from("moodboards")
        .select("id,provider,url,title,description,thumbnail_url,og_image,tags")
        .in("id", data.linked_moodboard_ids);
      setMoodboards(mb || []);
    }
    setLoading(false);
  }

  // No "Are you sure?": the work leaves at once, Undo for 5 s, then it's done.
  function remove() {
    router.push("/dashboard/works");
    later({ title: t("aw.deleted", { title: artwork?.title || "" }),
      commit: async () => { await createClient().from("artworks").delete().eq("id", id); },
      undo: () => router.push(`/dashboard/artworks/${id}`) });
  }
  function archive() {
    const before = artwork?.status;
    setArtwork((p: any) => ({ ...p, status: "archived" }));
    later({ title: t("aw.archived"),
      commit: async () => { await createClient().from("artworks").update({ status: "archived" }).eq("id", id); },
      undo: () => setArtwork((p: any) => ({ ...p, status: before })) });
  }

  async function handleDuplicate() {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user || !artwork) return;
    const { id: _id, created_at, updated_at, certificate_id, notes, materials_cost, time_spent, digital_file_url, ...rest } = artwork;
    const { data } = await sb.from("artworks").insert({ ...rest, user_id: user.id, title: `${artwork.title} (copy)`, status: "concept" }).select().single();
    if (data) {
      if (notes || materials_cost || time_spent || digital_file_url) {
        await savePrivate(sb, data.id, user.id, { notes: notes ?? null, materials_cost: materials_cost ?? null, time_spent: time_spent ?? null, digital_file_url: digital_file_url ?? null });
      }
      router.push(`/dashboard/artworks/${data.id}`);
    }
  }

  const images: string[] = Array.isArray(artwork?.images) ? artwork.images.filter(Boolean) : [];

  // Lightbox keyboard controls
  const onKey = useCallback((e: KeyboardEvent) => {
    if (lightbox === null) return;
    if (e.key === "Escape") setLightbox(null);
    if (e.key === "ArrowLeft") setLightbox(l => Math.max(0, (l ?? 0) - 1));
    if (e.key === "ArrowRight") setLightbox(l => Math.min(images.length - 1, (l ?? 0) + 1));
  }, [lightbox, images.length]);
  useEffect(() => {
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onKey]);

  // ── Loading ───────────────────────────────────────────────────
  if (loading) return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" aria-busy="true" aria-label="Loading artwork">
      <Skeleton className="aspect-[4/3] w-full rounded-card" />
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-40 w-full rounded-card" />
        <Skeleton className="h-32 w-full rounded-card" />
      </div>
    </div>
  );

  if (!artwork) return (
    <EmptyState
      icon={<ImageIcon size={22} aria-hidden />}
      title="Artwork not found"
      description="It may have been deleted, or the link is wrong."
      action={<ButtonLink href="/dashboard/works" size="sm"><ArrowLeft size={15} aria-hidden /> Back to artworks</ButtonLink>}
    />
  );

  const typeLabel = ART_TYPE_LABEL[artwork.art_type] || ART_TYPE_LABEL.physical;
  const authCfg   = AUTH_CFG[artwork.authentication_status || "pending"] || AUTH_CFG.pending;
  const saleLabel = artwork.sale_method ? SALE_LABELS[artwork.sale_method] : null;
  const dims      = [artwork.width_cm, artwork.height_cm, artwork.depth_cm].filter(Boolean).join(" × ");
  const hasDims   = !!dims;
  const isDigital = artwork.art_type === "digital" || artwork.art_type === "mixed";
  const price     = formatPrice(artwork.price, artwork.currency);
  const meta      = [artwork.medium, hasDims ? `${dims} cm` : null, artwork.year].filter(Boolean).join(" · ");

  const ready = !isSold(artwork) && missingForWall(artwork).length === 0;
  const sellable = !["sold", "reserved", "concept", "in_progress"].includes(toStageKey(artwork.status)) && artwork.sale_method !== "not_for_sale";
  const publicUrl = typeof window !== "undefined" && username ? `${window.location.origin}/${username}/${id}` : "";

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-5 font-ui">

      {/* ── Lightbox: tap a photo for full screen ── */}
      {lightbox !== null && images.length > 0 && (
        <div role="dialog" aria-modal="true" aria-label={`${artwork.title}, ${lightbox + 1} / ${images.length}`}
          className="am-tab-in fixed inset-0 z-modal grid place-items-center bg-inverse" onClick={() => setLightbox(null)}>
          <button type="button" aria-label="Close" onClick={e => { e.stopPropagation(); setLightbox(null); }}
            className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-pill text-on-inverse hover:bg-n-700">
            <X size={22} aria-hidden />
          </button>
          {images.length > 1 && (
            <>
              <button type="button" aria-label="Previous image" onClick={e => { e.stopPropagation(); setLightbox(l => Math.max(0, (l ?? 0) - 1)); }}
                className="absolute left-3 grid h-11 w-11 place-items-center rounded-pill text-on-inverse hover:bg-n-700"><ChevronLeft size={24} aria-hidden /></button>
              <button type="button" aria-label="Next image" onClick={e => { e.stopPropagation(); setLightbox(l => Math.min(images.length - 1, (l ?? 0) + 1)); }}
                className="absolute right-3 grid h-11 w-11 place-items-center rounded-pill text-on-inverse hover:bg-n-700"><ChevronRight size={24} aria-hidden /></button>
            </>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[lightbox]} alt={artwork.title} className="max-h-[88vh] max-w-[94vw] object-contain" onClick={e => e.stopPropagation()} />
        </div>
      )}

      {/* ── The work (Main AR-WORK): photos you swipe, tap for full screen ── */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="-mx-4 sm:mx-0 lg:sticky lg:top-8">
          {images.length ? (
            <Gallery grow images={images} alt={artwork.title} onOpen={i => setLightbox(i)} className="aspect-[4/3] sm:rounded-card" />
          ) : (
            <Link href={`/dashboard/artworks/new?finish=${id}`} className="am-press grid aspect-[4/3] w-full place-items-center bg-sunken text-fg-2 sm:rounded-card">
              <span className="flex flex-col items-center gap-2 font-ui text-label font-semibold"><ImageIcon size={36} aria-hidden /> {t("aw.add_photos")}</span>
            </Link>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="break-words font-display text-[40px] font-extrabold leading-[0.95] text-fg sm:text-display">{artwork.title}</h1>
              <p className="font-ui text-body text-fg-2">
                {meta}{price && <>{meta ? " · " : ""}<b className="font-bold tabular-nums text-fg">{price}</b></>}
              </p>
            </div>
            <Menu label={t("aw.more")} trigger={<MoreHorizontal size={20} aria-hidden />} items={[
              { label: t("aw.edit"), onSelect: () => router.push(`/dashboard/artworks/${id}/edit`) },
              { label: t("aw.duplicate"), onSelect: handleDuplicate },
              { label: t("aw.archive"), onSelect: () => archive() },
              { label: t("aw.delete"), onSelect: () => remove(), danger: true },
            ]} />
          </div>

          {/* Four actions; each opens a sheet or the place it belongs, you never lose the work. */}
          <div className="am-stagger grid grid-cols-4 gap-2.5">
            <Action icon={<MapPin size={22} aria-hidden />} label={t("work.place")} href={`/dashboard/places?work=${id}`} disabled={isSold(artwork)} />
            <Action icon={<CircleDollarSign size={22} aria-hidden />} label={t("work.sell")} onClick={() => setSheet("sell")} />
            <Action icon={<Tags size={22} aria-hidden />} label={t("work.label")} href={`/dashboard/labels/make?work=${id}`} />
            <Action icon={<Share size={22} aria-hidden />} label={t("work.share")} onClick={() => setSheet("share")} />
          </div>

          {/* One line that says where this work stands. */}
          {onShow ? (
            <Link href={`/dashboard/contracts/${onShow.contract}`} className="am-press flex items-center gap-2.5 rounded-control bg-mango-soft px-4 py-3 font-ui text-body-sm font-semibold text-fg">
              <MapPin size={18} aria-hidden className="shrink-0" /> {t("aw.on_show", { place: onShow.venue })}
              {onShow.until && <span className="font-normal text-fg-2">· {t("aw.until", { date: asDate(onShow.until).toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { day: "numeric", month: locale === "cs" ? "numeric" : "short" }) })}</span>}
            </Link>
          ) : isSold(artwork) ? (
            <p className="flex items-center gap-2.5 rounded-control bg-sunken px-4 py-3 font-ui text-body-sm font-semibold text-fg"><BadgeCheck size={18} aria-hidden /> {t("aw.sold")}</p>
          ) : ready ? (
            <p className="flex items-center gap-2.5 rounded-control bg-ok-well px-4 py-3 font-ui text-body-sm font-semibold text-fg"><Check size={18} aria-hidden className="text-ok" /> {t("aw.ready")}</p>
          ) : (
            <Link href={`/dashboard/artworks/new?finish=${id}`} className="am-press flex items-center gap-2.5 rounded-control bg-mango-soft px-4 py-3 font-ui text-body-sm text-fg">
              <span className="min-w-0 flex-1"><b className="font-semibold">{t("aw.almost")}</b> {t("aw.add_missing", { what: missingForWall(artwork).join(", ") })}</span>
              <ChevronRight size={18} aria-hidden className="shrink-0" />
            </Link>
          )}

          {artwork.description && <p className="whitespace-pre-line font-ui text-body text-fg">{artwork.description}</p>}

          {/* Where it's been: scans, people and Buy taps. */}
          <section className="flex flex-col gap-3">
            <h2 className="font-display text-h2 font-extrabold text-fg">{t("aw.story")}</h2>
            <ScanStats artworkId={id} showPeople compact title={t("aw.labels")} makeHref={`/dashboard/labels/make?work=${id}`} />
          </section>

          {/* Everything else stays folded until you want it. */}
          <div className="flex flex-col border-t-hair border-line">
            <Fold title={t("aw.details")}>
              <dl>
                {artwork.year && <InfoRow label={t("aw.year")} value={artwork.year} mono />}
                {artwork.medium && <InfoRow label={t("aw.medium")} value={artwork.medium} />}
                {hasDims && <InfoRow label={t("aw.size")} value={`${dims} cm`} mono />}
                {artwork.framed !== null && artwork.framed !== undefined && <InfoRow label={t("aw.framed")} value={artwork.framed ? t("aw.yes") : t("aw.no")} />}
                <InfoRow label={t("aw.authenticity")} value={<Badge tone={authCfg.tone}>{authCfg.label}</Badge>} />
                {saleLabel && <InfoRow label={t("aw.sale")} value={saleLabel} />}
                {artwork.edition_total && <InfoRow label={t("aw.edition")} value={`${artwork.edition_number ? `${artwork.edition_number} / ` : ""}${artwork.edition_total}`} mono />}
                <InfoRow label={t("aw.type")} value={typeLabel} />
              </dl>
            </Fold>
            <Link href={`/dashboard/artworks/${id}/passport`} className="am-press flex items-center gap-3 border-b-hair border-line py-4">
              <Shield size={18} aria-hidden className={artwork.certificate_id ? "text-ok" : "text-fg-2"} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-ui text-body font-semibold text-fg">{t("aw.passport")}</span>
                <span className="truncate font-ui text-caption text-fg-3">{artwork.certificate_id ? artwork.certificate_id : t("aw.passport_sub")}</span>
              </span>
              <ChevronRight size={18} aria-hidden className="text-fg-3" />
            </Link>
            {(artwork.materials_cost || artwork.time_spent || artwork.notes) && (
              <Fold title={t("aw.private")} hint={t("aw.only_you")}>
                <dl>
                  {artwork.materials_cost && <InfoRow label={t("aw.cost")} value={formatPrice(artwork.materials_cost, artwork.currency)} mono />}
                  {artwork.time_spent && <InfoRow label={t("aw.time")} value={`${artwork.time_spent} h`} mono />}
                </dl>
                {artwork.notes && <p className="whitespace-pre-line py-3 font-ui text-body-sm text-fg-2">{artwork.notes}</p>}
              </Fold>
            )}
            {isDigital && artwork.digital_file_url && (
              <a href={artwork.digital_file_url} target="_blank" rel="noopener noreferrer" className="am-press flex items-center gap-3 border-b-hair border-line py-4 font-ui text-body font-semibold text-fg">
                <ExternalLink size={18} aria-hidden /> {t("aw.file")}
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Sell it: price, the Buy button's link, record a sale. */}
      <Sheet open={sheet === "sell"} onClose={() => setSheet(null)} title={t("work.sell")} description={price || t("aw.no_price")}>
        <div className="flex flex-col gap-4">
          {artwork.user_id && <BuyLinkCard workId={id} userId={artwork.user_id} sellable={sellable} />}
          <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2" onClick={() => { setSheet(null); setRecording(true); }}>
            <BadgeCheck size={18} aria-hidden /> {t("aw.record_sale")}
          </Button>
          <ButtonLink href={`/dashboard/artworks/${id}/edit`} variant="secondary" className="am-press w-full">{t("aw.change_price")}</ButtonLink>
        </div>
      </Sheet>

      {/* Share (P3): the work's own public page. */}
      <Sheet open={sheet === "share"} onClose={() => setSheet(null)} title={t("work.share")} description={publicUrl ? publicUrl.replace(/^https?:\/\//, "") : t("aw.share_no_name")}>
        <div className="flex flex-col gap-3">
          {publicUrl ? (
            <>
              <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2" onClick={async () => {
                try { if (navigator.share) { await navigator.share({ title: artwork.title, url: publicUrl }); return; } } catch { return; }
                await navigator.clipboard?.writeText(publicUrl).catch(() => {});
                toast({ title: t("aw.copied") }); setSheet(null);
              }}><Share size={18} aria-hidden /> {t("aw.share_link")}</Button>
              <Button variant="secondary" className="am-press w-full" onClick={async () => { await navigator.clipboard?.writeText(publicUrl).catch(() => {}); toast({ title: t("aw.copied") }); setSheet(null); }}>
                <Copy size={16} aria-hidden /> {t("aw.copy")}
              </Button>
              <a href={publicUrl} target="_blank" rel="noopener" className={buttonClasses("ghost") + " w-full"}><ExternalLink size={16} aria-hidden /> {t("aw.open_page")}</a>
            </>
          ) : (
            <ButtonLink href="/dashboard/profile" variant="primary" className="w-full">{t("aw.pick_name")}</ButtonLink>
          )}
        </div>
      </Sheet>

      {recording && artwork.user_id && (
        <SaleFlow open userId={artwork.user_id} defaultCurrency={artwork.currency || "CZK"} clients={[]}
          works={[{ id, title: artwork.title, images, price: artwork.price, currency: artwork.currency, status: artwork.status }]}
          startWork={id} onClose={() => setRecording(false)} onSaved={() => { setRecording(false); load(); }} />
      )}
    </div>
  );
}

function Action({ icon, label, href, onClick, disabled }: { icon: React.ReactNode; label: string; href?: string; onClick?: () => void; disabled?: boolean }) {
  const inner = (
    <>
      <span className="grid h-14 w-14 place-items-center rounded-card border-outline border-ink bg-surface text-fg shadow-hard-1">{icon}</span>
      <span className="font-ui text-label font-semibold text-fg">{label}</span>
    </>
  );
  const cls = cn("am-press flex flex-col items-center gap-1.5", disabled && "pointer-events-none opacity-40");
  return href ? <Link href={href} className={cls} aria-disabled={disabled}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="border-b-hair border-line">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="am-press flex w-full items-center gap-3 py-4 text-left">
        <span className="flex-1 font-ui text-body font-semibold text-fg">{title}{hint && <span className="ml-2 font-normal text-fg-3">{hint}</span>}</span>
        <ChevronDown size={18} aria-hidden className={cn("text-fg-3 transition-transform duration-200", open && "rotate-180")} />
      </button>
      <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="min-h-0 overflow-hidden"><div className="pb-3">{children}</div></div>
      </div>
    </section>
  );
}
