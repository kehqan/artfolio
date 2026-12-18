"use client";
import { editionLine, workSize } from "@/lib/art-kind";
import { mediumText } from "@/lib/medium";
import { formatSize } from "@/lib/format";
import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ScanStats } from "@/components/labels/ScanStats";
import { SellSheet } from "@/components/buy/SellSheet";
import { createClient } from "@/lib/supabase/client";
import { loadPrivate } from "@/lib/artwork-private";
import {
  ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Banknote,
  Archive, ExternalLink, EyeOff, ImageIcon, MapPin, Megaphone, MoreHorizontal, Shield, Tags, Trash2, X,
} from "lucide-react";
import { Badge, Button, ButtonLink, EmptyState, Menu, Sheet, Skeleton, buttonClasses, cn } from "@/components/ui";
import { Gallery } from "@/components/public/Gallery";
import { Switch } from "@/components/ui/Switch";
import { ONLY_ME, isOnlyMe } from "@/lib/visibility";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useMarkSold } from "@/components/sold/useMarkSold";
import { useT } from "@/lib/i18n";
import { SaleFlow } from "@/app/dashboard/sales/SaleFlow";
import { toStageKey, formatPrice } from "@/lib/artwork-stage";
import { isSold, missingForWall } from "@/lib/places";
import { WorkStatusLine } from "@/components/works/WorkStatusLine";
import { localDay } from "@/lib/dates";
import { SHARE_KINDS, promoUrl } from "@/lib/promote";
import type { MessageKey } from "@/i18n/en";

const ART_TYPE_LABEL: Record<string, MessageKey> = {
  physical: "ed.kind.physical",
  digital: "ed.kind.digital",
  print: "ed.kind.print",
  mixed: "ed.kind.mixed",
};

const AUTH_CFG: Record<string, { label: MessageKey; tone: "ok" | "warn" | "neutral" }> = {
  original:        { label: "pp.au_original",        tone: "ok" },
  limited_edition: { label: "pp.au_limited_edition", tone: "warn" },
  reproduction:    { label: "pp.au_reproduction",    tone: "neutral" },
  pending:         { label: "aw.au_none",            tone: "neutral" },
};

const SALE_LABELS: Record<string, MessageKey> = {
  direct:           "aw.sm_direct",
  inquiry:          "aw.sm_inquiry",
  price_on_request: "aw.sm_price_on_request",
  auction:          "aw.sm_auction",
  not_for_sale:     "aw.sm_not_for_sale",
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
  const [sheet,      setSheet]      = useState<null | "sell" | "share" | "delete">(null);
  // What deleting would also take with it, counted when the question opens
  // (round 2 testers: "Delete doesn't mention that a café is asking for it").
  const [costs, setCosts] = useState<{ deals: string[]; labels: number; certs: number; sales: number } | null>(null);
  useEffect(() => {
    if (sheet !== "delete") return;
    let live = true;
    (async () => {
      const sb = createClient();
      const [d, l, c, sa] = await Promise.all([
        sb.from("deals").select("venue_id,artist_id,status").contains("artwork_ids", [id]).in("status", ["sent", "interested", "agreement_sent", "signed"]),
        sb.from("wall_labels").select("id", { count: "exact", head: true }).eq("artwork_id", id),
        sb.from("certificates").select("id", { count: "exact", head: true }).eq("artwork_id", id),
        sb.from("sales").select("id", { count: "exact", head: true }).eq("artwork_id", id),
      ]);
      const others = ((d.data || []) as { venue_id: string; artist_id: string }[]).map(x => (x.venue_id === artwork?.user_id ? x.artist_id : x.venue_id));
      let names: string[] = [];
      if (others.length) {
        const { data } = await sb.from("profiles").select("id,full_name,username").in("id", others);
        names = others.map(o => { const p = (data || []).find((x: { id: string }) => x.id === o) as { full_name?: string; username?: string } | undefined; return p?.full_name || p?.username || ""; }).filter(Boolean);
      }
      if (live) setCosts({ deals: [...new Set(names)], labels: l.count || 0, certs: c.count || 0, sales: sa.count || 0 });
    })().catch(() => { if (live) setCosts(null); });
    return () => { live = false; };
  }, [sheet, id, artwork?.user_id]);
  const [seen,       setSeen]       = useState<{ seen: number; things: number } | null>(null);
  const [sharing,    setSharing]    = useState(false);
  const [recording,  setRecording]  = useState(false);
  const [username,   setUsername]   = useState<string | null>(null);
  const { t, tn, locale } = useT();
  const { later, toast } = useJourney();
  const markSold = useMarkSold();

  // "Only me": off the public page, Explore and cafés; still in your Works.
  async function setOnlyMe(on: boolean) {
    if (!artwork) return;
    const before = artwork.visibility_online ?? null;
    setArtwork((a: any) => a && { ...a, visibility_online: on ? ONLY_ME : null });
    const { error } = await createClient().from("artworks").update({ visibility_online: on ? ONLY_ME : null }).eq("id", id);
    if (error) { setArtwork((a: any) => a && { ...a, visibility_online: before }); toast({ title: t("common.try_again") }); return; }
    toast({ title: t(on ? "aw.only_me_on" : "aw.only_me_off"), tone: "ok" });
  }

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

  // "Seen 87 times": promotions and wall labels together (database/migrations/20261210_promotions.sql).
  useEffect(() => {
    createClient().rpc("works_seen", { p_artwork_ids: [id] }).then(({ data }) => {
      const r = (data as { seen: number; things: number }[] | null)?.[0];
      if (r) setSeen({ seen: Number(r.seen) || 0, things: Number(r.things) || 0 });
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

  // One tap Sold: the page shows Sold at once; the sale, offers, label and
  // certificate follow when Undo has passed.
  function soldNow() {
    if (!artwork) return;
    setSheet(null);
    const before = artwork.status;
    const edition = (artwork.edition_total ?? 0) > 1 || !!artwork.edition_open;
    markSold([{ id, title: artwork.title }], {
      apply: () => { if (!edition) setArtwork((p: any) => ({ ...p, status: "sold" })); },
      revert: () => setArtwork((p: any) => ({ ...p, status: before })),
      done: () => { void load(); },
    });
  }

  async function shareTo(kind: (typeof SHARE_KINDS)[number]) {
    if (!username) return;
    setSharing(true);
    const sb = createClient();
    const { data } = await sb.from("promotions").insert({ artwork_id: id, kind, source: "share" }).select("code").single();
    setSharing(false);
    // Without its own link (database not updated yet), share the page itself.
    const url = data?.code ? promoUrl(data.code) : `${window.location.origin}/${username}/${id}`;
    setSheet(null);
    try { if (navigator.share) { await navigator.share({ title: artwork?.title, url }); return; } } catch { return; }
    await navigator.clipboard?.writeText(url).catch(() => {});
    toast({ title: t("aw.copied") });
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
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" aria-busy="true" aria-label={t("aw.loading")}>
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
      title={t("aw.not_found")}
      description={t("aw.not_found_body")}
      action={<ButtonLink href="/dashboard/works" size="sm"><ArrowLeft size={15} aria-hidden /> {t("aw.back_works")}</ButtonLink>}
    />
  );

  const typeLabel = ART_TYPE_LABEL[artwork.art_type] || ART_TYPE_LABEL.physical;
  const authCfg   = AUTH_CFG[artwork.authentication_status || "pending"] || AUTH_CFG.pending;
  const saleLabel = artwork.sale_method ? SALE_LABELS[artwork.sale_method] : null;
  const dims      = workSize(artwork, locale);
  const edLine    = editionLine(artwork, locale);
  const hasDims   = !!dims;
  const isDigital = artwork.art_type === "digital" || artwork.art_type === "mixed";
  const price     = formatPrice(artwork.price, artwork.currency);
  const meta      = [mediumText(artwork.medium, locale), hasDims ? dims : null, artwork.year].filter(Boolean).join(" · ");

  const sellable = !["sold", "reserved", "concept", "in_progress"].includes(toStageKey(artwork.status)) && artwork.sale_method !== "not_for_sale";
  const publicUrl = typeof window !== "undefined" && username ? `${window.location.origin}/${username}/${id}` : "";

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-5 font-ui">

      {/* ── Lightbox: tap a photo for full screen ── */}
      {lightbox !== null && images.length > 0 && (
        <div role="dialog" aria-modal="true" aria-label={`${artwork.title}, ${lightbox + 1} / ${images.length}`}
          className="am-tab-in fixed inset-0 z-modal grid place-items-center bg-inverse" onClick={() => setLightbox(null)}>
          <button type="button" aria-label={t("common.close")} onClick={e => { e.stopPropagation(); setLightbox(null); }}
            className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-pill text-on-inverse hover:bg-n-700">
            <X size={22} aria-hidden />
          </button>
          {images.length > 1 && (
            <>
              <button type="button" aria-label={t("wd.prev")} onClick={e => { e.stopPropagation(); setLightbox(l => Math.max(0, (l ?? 0) - 1)); }}
                className="absolute left-3 grid h-11 w-11 place-items-center rounded-pill text-on-inverse hover:bg-n-700"><ChevronLeft size={24} aria-hidden /></button>
              <button type="button" aria-label={t("wd.next")} onClick={e => { e.stopPropagation(); setLightbox(l => Math.min(images.length - 1, (l ?? 0) + 1)); }}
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
            <Gallery grow images={images} alt={artwork.title} onOpen={i => setLightbox(i)} className="aspect-[4/3]" />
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
              {/* A print of 20 sells copy by copy (database/migrations/20261216_editions.sql). */}
              {(artwork.edition_total ?? 0) > 1 && (
                <p className="mt-1 self-start rounded-pill border-outline border-ink bg-mango-soft px-3 py-1 font-ui text-label font-bold tabular-nums">
                  {tn("aw.edition_left", Math.max(0, artwork.edition_total - (artwork.editions_sold ?? 0)), { of: artwork.edition_total })}
                </p>
              )}
            </div>
            <Menu label={t("aw.more")} trigger={<MoreHorizontal size={20} aria-hidden />} items={[
              { label: t("work.share"), onSelect: () => setSheet("share") },
              { label: t("aw.edit"), onSelect: () => router.push(`/dashboard/artworks/${id}/edit`) },
              { label: t("aw.delete"), onSelect: () => setSheet("delete"), danger: true },
            ]} />
          </div>

          {/* Four actions; each opens a sheet or the place it belongs, you never lose the work. */}
          <div className="am-stagger grid grid-cols-4 gap-2.5">
            {/* Sold: no wall to find any more; its certificate is the next thing to hand over. */}
            {isSold(artwork)
              ? <Action icon={<Shield size={22} aria-hidden />} label={t("aw.passport")} href={`/dashboard/artworks/${id}/passport`} />
              : <Action icon={<MapPin size={22} aria-hidden />} label={t("work.place")} href={`/dashboard/places?work=${id}`} />}
            <Action icon={<Banknote size={22} aria-hidden />} label={t("work.sell")} onClick={() => setSheet("sell")} />
            <Action icon={<Megaphone size={22} aria-hidden />} label={t("work.promote")} href={`/dashboard/artworks/${id}/promote`} />
            <Action icon={<Tags size={22} aria-hidden />} label={t("work.label")} href={`/dashboard/labels/make?work=${id}`} />
          </div>

          {/* Out in the world: how often it was seen, one line into Promote. */}
          {seen && (seen.seen > 0 || seen.things > 0) && (
            <Link href={`/dashboard/artworks/${id}/promote`} className="am-press flex items-center gap-2.5 rounded-control border-hair border-line bg-surface px-4 py-3 font-ui text-body-sm text-fg">
              <Megaphone size={18} aria-hidden className="shrink-0" />
              <span className="min-w-0 flex-1">{seen.seen > 0 ? <b className="font-semibold">{tn("pr.h_seen", seen.seen)}</b> : t("pr.line_none")}</span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />
            </Link>
          )}

          {/* Hidden by the Artomango team (a report or take-down): say so plainly. */}
          {artwork.hidden_by_admin && (
            <div role="status" className="flex flex-col gap-1 rounded-control border-outline border-ink bg-mango-soft px-4 py-3">
              <b className="font-ui text-body-sm font-semibold text-fg">{t("aw.hidden_by_us")}</b>
              <span className="font-ui text-caption text-fg-2">{artwork.hidden_note || t("aw.hidden_by_us_sub")}</span>
            </div>
          )}

          {/* One line that says where this work stands. */}
          {/* Hidden works say so in the Only me row below, not "Places can see it". */}
          {!(isOnlyMe(artwork) && !onShow && !isSold(artwork)) && <WorkStatusLine onShow={onShow} sold={isSold(artwork)} missing={isSold(artwork) ? [] : missingForWall(artwork)} finishHref={`/dashboard/artworks/new?finish=${id}`} />}

          <div className={cn("flex items-center gap-3 rounded-control border-hair px-4 py-3", isOnlyMe(artwork) ? "border-ink bg-mango-soft" : "border-line bg-surface")}>
            <EyeOff size={18} aria-hidden className="shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              <b id="only-me" className="font-ui text-body-sm font-semibold text-fg">{t("aw.only_me")}</b>
              <span className="font-ui text-caption text-fg-2">{t(isOnlyMe(artwork) ? "aw.only_me_sub_on" : "aw.only_me_sub")}</span>
            </span>
            <Switch checked={isOnlyMe(artwork)} onChange={setOnlyMe} label={t("aw.only_me")} />
          </div>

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
                {artwork.medium && <InfoRow label={t("aw.medium")} value={mediumText(artwork.medium, locale)} />}
                {hasDims && <InfoRow label={t("aw.size")} value={dims} mono />}
                {artwork.framed !== null && artwork.framed !== undefined && <InfoRow label={t("aw.framed")} value={artwork.framed ? t("aw.yes") : t("aw.no")} />}
                <InfoRow label={t("aw.authenticity")} value={<Badge tone={authCfg.tone}>{t(authCfg.label)}</Badge>} />
                {saleLabel && <InfoRow label={t("aw.sale")} value={t(saleLabel)} />}
                {edLine && <InfoRow label={t("aw.edition")} value={edLine} />}
                {artwork.series && <InfoRow label={t("aw.series")} value={artwork.series} />}
                <InfoRow label={t("aw.type")} value={t(typeLabel)} />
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
      <SellSheet open={sheet === "sell"} onClose={() => setSheet(null)} sellable={sellable}
        work={{ id, user_id: artwork.user_id, price: artwork.price, currency: artwork.currency }}
        onPrice={(p, c) => setArtwork((a: any) => ({ ...a, price: p, currency: c }))}
        onRecord={() => { setSheet(null); setRecording(true); }}
        soldOut={isSold(artwork) && !((artwork.edition_total ?? 0) > 1 || artwork.edition_open)} onSold={soldNow} />

      {/* Share: the work's own page. Asking where it goes gives the share its
          own link, so it shows up by itself in the work's journey (Promote). */}
      <Sheet open={sheet === "share"} onClose={() => setSheet(null)} title={t("work.share")} description={publicUrl ? t("pr.share_where") : t("aw.share_no_name")}>
        <div className="flex flex-col gap-3">
          {publicUrl ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {SHARE_KINDS.map(k => (
                  <button key={k} type="button" disabled={sharing} onClick={() => shareTo(k)}
                    className="am-press h-14 rounded-control border-outline border-ink bg-surface px-3 text-left font-ui text-label font-bold text-fg shadow-hard-1 disabled:opacity-60">
                    {t(`pr.share.${k}` as const)}
                  </button>
                ))}
              </div>
              <p className="font-ui text-caption text-fg-3">{t("pr.share_hint")}</p>
              <a href={publicUrl} target="_blank" rel="noopener" className={buttonClasses("ghost") + " w-full"}><ExternalLink size={16} aria-hidden /> {t("aw.open_page")}</a>
            </>
          ) : (
            <ButtonLink href="/dashboard/profile" variant="primary" className="w-full">{t("aw.pick_name")}</ButtonLink>
          )}
        </div>
      </Sheet>

      {/* Delete: archiving is the kinder default, deleting is for good. */}
      <Sheet open={sheet === "delete"} onClose={() => setSheet(null)} title={t("aw.delete_q", { title: artwork.title })} description={t("aw.delete_sub")}>
        <div className="flex flex-col gap-2.5">
          {costs && (costs.deals.length > 0 || costs.labels > 0 || costs.certs > 0 || costs.sales > 0) && (
            <div className="flex flex-col gap-1 rounded-card border-hair border-bad bg-bad-well px-4 py-3 font-ui text-body-sm text-fg" role="note">
              <b className="font-semibold">{t("aw.del_also")}</b>
              <ul className="list-disc pl-5">
                {costs.deals.length > 0 && <li>{t("aw.del_deals", { names: costs.deals.join(", ") })}</li>}
                {costs.labels > 0 && <li>{tn("aw.del_labels", costs.labels)}</li>}
                {costs.certs > 0 && <li>{tn("aw.del_certs", costs.certs)}</li>}
                {costs.sales > 0 && <li>{tn("aw.del_sales", costs.sales)}</li>}
              </ul>
            </div>
          )}
          <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2" onClick={() => { setSheet(null); archive(); }}>
            <Archive size={18} aria-hidden /> {t("aw.archive_instead")}
          </Button>
          <button type="button" onClick={() => { setSheet(null); remove(); }}
            className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-bad bg-surface font-ui text-control font-bold text-bad">
            <Trash2 size={18} aria-hidden /> {t("aw.delete_forever")}
          </button>
          <button type="button" onClick={() => setSheet(null)} className="am-press h-11 font-ui text-label font-semibold text-fg-2">{t("pub.cancel")}</button>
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
