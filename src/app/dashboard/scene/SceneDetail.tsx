"use client";
import { WallTerms } from "@/components/places/WallTerms";
import { safeHref } from "@/lib/safe-url";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { ChevronRight as Arrow, ExternalLink, Inbox, Pencil, Send, Trash2 } from "lucide-react";
import { Avatar, Button, Sheet } from "@/components/ui";
import { Gallery } from "@/components/public/Gallery";
import { WallArt } from "@/components/places/WallArt";
import { durationText, useT } from "@/lib/i18n";
import { type FeedItem, wallDetails } from "./feed";

type Props = {
  item: FeedItem | null;
  mine: boolean;
  onClose: () => void;
  onMessage: (item: FeedItem) => void;
  /** Replaces "Message …" on the main button, for example "Offer a work". */
  actionLabel?: string;
  onEdit: (item: FeedItem) => void;
  onDelete: (item: FeedItem) => Promise<void>;
};

export function SceneDetail({ item: live, mine, onClose, onMessage, actionLabel, onEdit, onDelete }: Props) {
  const { t, locale } = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [offers, setOffers] = useState<{ total: number; fresh: number } | null>(null);
  // Keep the last place on screen while the sheet slides away.
  const last = useRef<FeedItem | null>(null);
  if (live) last.current = live;
  const item = live || last.current;
  // Offer a work: this sheet hands over to the offer sheet in place (morph).
  const [handing, setHanding] = useState(false);
  useEffect(() => { if (live) setHanding(false); }, [live]);

  // On your own wall post: how many works people have offered for it.
  const poolId = mine && item?.source === "pool" ? item.id : null;
  useEffect(() => {
    setOffers(null);
    if (!poolId) return;
    createClient().from("deals").select("id,status,started_by,venue_id").eq("pool_request_id", poolId).then(({ data, error }) => {
      if (error || !data) return;
      const live = data.filter(d => d.status !== "withdrawn");
      setOffers({ total: live.length, fresh: live.filter(d => d.status === "sent" && d.started_by !== d.venue_id).length });
    });
  }, [poolId]);

  if (!item) return null;
  const imgs = item.images;
  const venuePost = item.poster?.role === "venue" || item.poster?.role === "gallery";
  const name = item.poster?.full_name || t("place.member");
  const close = () => { setConfirming(false); onClose(); };
  const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", locale === "cs" ? { day: "numeric", month: "numeric", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });

  // The facts as tiles (Main AR-PLACE): what they want, money, time.
  const wd = wallDetails(item);
  const tiles: [string, string][] = [];
  if (item.raw?.num_artists) tiles.push([t("place.looking_for"), t("place.artists", { n: item.raw.num_artists })]);
  if (wd.wall) tiles.push([t("place.wall"), wd.wall]);
  if (wd.sells != null) tiles.push([t("place.sells"), wd.sells ? (wd.commission != null ? t("place.sells_yes_share", { n: wd.commission }) : t("place.sells_yes")) : t("place.sells_no")]);
  if (wd.duration) tiles.push([t("place.how_long"), durationText(locale, wd.duration)]);
  if (item.deadline) tiles.push([t("place.apply_by"), day(item.deadline)]);
  if (item.kind === "show" && item.start) tiles.push([t("place.when"), item.end && item.end !== item.start ? `${day(item.start)} – ${day(item.end)}` : day(item.start)]);
  else if (item.start) tiles.push([t("place.starts"), day(item.start)]);
  if (item.price) tiles.push([t("place.price_from"), item.price]);
  const sub = [item.where || (item.online ? "Online" : ""), venuePost && item.title !== name ? item.title : ""].filter(Boolean).join(" · ");

  const footer = mine ? (
    confirming ? (
      <>
        <span className="mr-auto font-ui text-body-sm text-fg-2">{t("place.delete_q")}</span>
        <Button variant="ghost" onClick={() => setConfirming(false)}>{t("place.keep")}</Button>
        <Button variant="danger" disabled={busy} onClick={async () => { setBusy(true); await onDelete(item); setBusy(false); close(); }}>
          {busy ? t("common.one_moment") : t("place.delete")}
        </Button>
      </>
    ) : (
      <>
        <Button variant="ghost" className="mr-auto" onClick={() => setConfirming(true)}><Trash2 size={15} aria-hidden /> {t("place.delete")}</Button>
        <Button variant="primary" onClick={() => { close(); onEdit(item); }}><Pencil size={15} aria-hidden /> {t("place.edit")}</Button>
      </>
    )
  ) : (
    <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2"
      onClick={() => { setHanding(true); onClose(); onMessage(item); }}>
      <Send size={18} aria-hidden /> {actionLabel || t("place.message", { name: venuePost ? name : name.split(" ")[0] })}
    </Button>
  );

  return (
    <Sheet open={!!live} onClose={close} footer={footer} leave={handing ? "none" : "slide"}>
      <div className="flex flex-col gap-5">
        <div className="-mx-5 -mt-1 lg:-mx-6">
          {imgs.length > 0
            ? <Gallery images={imgs} alt={item.title} className="aspect-[16/9]" />
            : <div className="aspect-[16/9] overflow-hidden"><WallArt seed={item.id} /></div>}
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="font-display text-h1 font-extrabold leading-none text-fg">{venuePost ? name : item.title}</h2>
          {(sub || !venuePost) && <p className="font-ui text-body-sm text-fg-2">{venuePost ? sub : [name, item.where].filter(Boolean).join(" · ")}</p>}
        </div>

        {tiles.length > 0 && (
          <dl className="am-stagger grid grid-cols-2 gap-2.5">
            {tiles.slice(0, 6).map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 rounded-control bg-sunken px-3.5 py-3">
                <dt className="font-ui text-caption text-fg-2">{k}</dt>
                <dd className="font-ui text-body font-bold text-fg">{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {item.description && <p className="whitespace-pre-line font-ui text-body text-fg">{item.description}</p>}

        {/* A wall post: the plain terms before anyone offers (Dec 2026 tester fixes). */}
        {!mine && venuePost && item.source === "pool" && <WallTerms terms={wd} />}

        {offers && offers.total > 0 && (
          <Link href="/dashboard/inbox/deals" onClick={close}
            className="am-press flex items-center gap-3 rounded-card border-outline border-ink bg-mango-soft p-3 shadow-hard-1">
            <Inbox size={18} aria-hidden className="shrink-0 text-fg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-ui text-body font-semibold text-fg">{t("place.offers", { n: offers.total })}</span>
              <span className="font-ui text-caption text-fg-2">{offers.fresh ? t("place.offers_waiting", { n: offers.fresh }) : t("place.offers_see")}</span>
            </span>
            <Arrow size={16} aria-hidden className="text-fg-2" />
          </Link>
        )}

        {item.link && (
          <a href={safeHref(item.link)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 self-start font-ui text-label font-semibold text-fg underline underline-offset-4">
            {t("place.open_link")} <ExternalLink size={13} aria-hidden />
          </a>
        )}

        {!mine && item.poster && (
          <div className="flex items-center gap-3 border-t-hair border-line pt-4">
            <Avatar name={name} src={item.poster.avatar_url} size="md" />
            <span className="min-w-0 flex-1 truncate font-ui text-body font-semibold text-fg">{name}</span>
            {item.poster.username && (
              <Link href={`/${item.poster.username}`} target="_blank" className="font-ui text-body-sm font-semibold text-fg underline-offset-4 hover:underline">
                {t("place.profile")}
              </Link>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
