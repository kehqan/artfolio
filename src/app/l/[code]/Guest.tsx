"use client";
// The QR guest page (Main frames G2, G3, G5): what a visitor sees after
// scanning a wall label. No app, no account. Photo first, then where it
// hangs, what it is, more on this wall, who made it, its passport. The bar
// at the bottom keeps price, ♡, Ask and Buy in reach. Czech or English.
import { mediumText } from "@/lib/medium";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { Avatar } from "@/components/ui";
import { Wordmark } from "@/components/brand/Wordmark";
import { Mat } from "@/components/public/PublicChrome";
import { BuyBar, LangSwitch } from "@/components/public/BuyBar";
import { ShelfChip } from "@/components/public/ShelfChip";
import { Gallery, rangeLocal } from "@/components/public/Gallery";
import { I18nProvider, useT } from "@/lib/i18n";
import { printedPrice } from "@/lib/labels";
import { FollowButton, PassportLink } from "./Actions";
import { OwnerCard, useIsOwner } from "./Owner";
import { useState } from "react";
import type { Page } from "./types";

const EVENT_EN: Record<string, string> = {
  created: "Made", sold: "Sold", transferred: "Changed hands", exhibited: "Shown", restored: "Restored", appraised: "Appraised", donated: "Donated", loaned: "Lent",
};
const EVENT_CS: Record<string, string> = {
  created: "Vzniklo", sold: "Prodáno", transferred: "Změna majitele", exhibited: "Vystaveno", restored: "Restaurováno", appraised: "Oceněno", donated: "Darováno", loaned: "Zapůjčeno",
};

export default function Guest({ p }: { p: Page }) {
  return <I18nProvider visitor><GuestView p={p} /></I18nProvider>;
}

function GuestView({ p }: { p: Page }) {
  const { t, tn, locale } = useT();
  const { label: l0, work: w, artist: a } = p;
  // The artist scanning their own label gets their card instead of Buy.
  const mine = useIsOwner(a?.id);
  const [soldHere, setSoldHere] = useState(false);
  const l = soldHere ? { ...l0, sold: true } : l0;
  const today = new Date().toISOString().slice(0, 10);
  const ended = !!l.ends_on && l.ends_on < today;
  const where = [l.place_name, l.place_city].filter(Boolean).join(", ");
  const num = (x: number) => x.toLocaleString(locale === "cs" ? "cs-CZ" : "en-GB");
  const size = [w.width_cm, w.height_cm, w.depth_cm].filter(x => x != null && Number(x) > 0).map(x => num(Number(x))).join(" × ");
  const meta = [mediumText(w.medium, locale), size && `${size} cm`, w.year].filter(Boolean).join(" · ");
  const price = l.sales === "price" ? printedPrice(w.price, w.currency) : null;
  const artistName = a?.full_name || "Artist";
  const first = artistName.split(" ")[0];
  const range = rangeLocal(locale, l.starts_on, l.ends_on);
  const EVENT = locale === "cs" ? EVENT_CS : EVENT_EN;

  return (
    <div className="min-h-screen bg-page pb-32 text-fg">
      <header className="mx-auto flex h-14 max-w-[1080px] items-center justify-between px-4 sm:px-6">
        <Wordmark />
        <Link href="/explore" className="font-ui text-label font-semibold text-fg-2 hover:text-fg">{t("pub.explore")}</Link>
      </header>

      <main className="mx-auto grid max-w-[1080px] gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12 md:px-6 md:pt-6">
        <div className="md:sticky md:top-6 md:self-start">
          <Gallery images={w.images || []} alt={w.title} className="aspect-[4/5] md:aspect-square" />
        </div>

        <div className="flex min-w-0 flex-col gap-6 px-4 md:px-0">
          {where && (
            <p className="am-push-in flex items-start gap-2 rounded-control bg-mango-soft px-3.5 py-2.5 font-ui text-body-sm text-fg">
              <MapPin size={16} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                {l.place?.username
                  ? <Link href={`/${l.place.username}`} className="font-semibold underline-offset-2 hover:underline">{t(ended ? "pub.was_on_view" : "pub.on_view", { place: where })}</Link>
                  : <span className="font-semibold">{t(ended ? "pub.was_on_view" : "pub.on_view", { place: where })}</span>}
                {range && <span className="text-fg-2"> · {range}</span>}
              </span>
            </p>
          )}

          <div className="flex flex-col gap-2">
            {a && <span className="font-ui text-body-sm font-semibold text-fg-2">{artistName}</span>}
            <div className="flex items-start justify-between gap-3">
              <h1 className="text-balance font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.01em] text-fg sm:text-display">{w.title}</h1>
              <LangSwitch className="mt-1" />
            </div>
            {meta && <p className="font-ui text-body text-fg-2">{meta}</p>}
          </div>

          {l.sold && <p className="font-ui text-body-sm text-fg-2">{t("pub.sold_note", { first })}</p>}

          {(l.note || w.description) && (
            <div className="flex flex-col gap-2">
              {l.note && <p className="font-ui text-body text-fg">{l.note}</p>}
              {w.description && <p className="whitespace-pre-line font-ui text-body text-fg-2">{w.description}</p>}
            </div>
          )}

          {p.neighbours.length > 0 && !ended && (
            <Block title={t("pub.more_wall")}>
              <Strip items={p.neighbours.map(n => ({ key: n.code, href: `/l/${n.code}`, image: n.image, title: n.title, sub: n.artist || undefined }))} />
            </Block>
          )}

          {p.more.length > 0 && (
            <Block title={t("pub.more_by", { first })}>
              <Strip items={p.more.map(m => ({ key: m.id, href: a?.username ? `/${a.username}/${m.id}` : `/artwork/${m.id}/passport`, image: m.image, title: m.title }))} />
              {a?.username && <Link href={`/${a.username}`} className="inline-flex items-center gap-1 self-start font-ui text-label font-semibold text-fg-2 hover:text-fg">{t("pub.see_all", { first })} <ArrowRight size={14} aria-hidden /></Link>}
            </Block>
          )}

          {a && (
            <div className="flex items-center gap-3 border-t-hair border-line pt-5">
              <Avatar name={artistName} src={a.avatar_url || undefined} size="md" />
              <div className="flex min-w-0 flex-1 flex-col">
                {a.username
                  ? <Link href={`/${a.username}`} className="truncate font-ui text-body font-semibold text-fg hover:underline">{artistName}</Link>
                  : <span className="truncate font-ui text-body font-semibold text-fg">{artistName}</span>}
                <span className="truncate font-ui text-caption text-fg-3">{[a.location, p.followers ? tn("pub.followers", p.followers) : ""].filter(Boolean).join(" · ")}</span>
              </div>
              <FollowButton code={l.code} artistId={a.id} artistFirst={first} />
            </div>
          )}

          <Block title={t("pub.passport")}>
            {p.passport.length ? (
              <ol className="flex flex-col gap-1.5">
                {p.passport.map((e, i) => (
                  <li key={i} className="grid grid-cols-[5.5rem_1fr] gap-3 font-ui text-body-sm">
                    <span className="tabular-nums text-fg-3">{e.date ? new Date(e.date + "T12:00:00").toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { month: locale === "cs" ? "numeric" : "short", year: "numeric" }) : "—"}</span>
                    <span className="text-fg">{EVENT[e.event_type] || e.event_type}{e.owner_name ? <span className="text-fg-2"> · {e.owner_name}</span> : null}{e.location ? <span className="text-fg-2"> · {e.location}</span> : null}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="font-ui text-body-sm text-fg-3">{t("pub.passport_none")}</p>
            )}
            <PassportLink code={l.code} href={`/artwork/${w.id}/passport`} count={p.passport_count} />
          </Block>

          <footer className="flex flex-col gap-2 border-t-hair border-line pt-5 font-ui text-caption text-fg-3">
            <span>{t("pub.footer")}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/register?role=artist" className="font-semibold text-fg-2 hover:text-fg">{t("pub.join_artist")}</Link>
              <Link href="/register?role=venue" className="font-semibold text-fg-2 hover:text-fg">{t("pub.join_place")}</Link>
              <Link href={`/report?url=${encodeURIComponent(`https://artomango.com/l/${l.code}`)}`} className="hover:text-fg">{t("pub.report")}</Link>
            </span>
          </footer>
        </div>
      </main>

      <ShelfChip />
      {mine && <OwnerCard workId={w.id} code={l.code} sold={l.sold} onSold={() => setSoldHere(true)} />}
      {!mine && a && l.sales !== "off" && (
        <BuyBar
          work={{ id: w.id, title: w.title, image: w.images?.[0] || null, href: `/l/${l.code}` }}
          artist={{ id: a.id, first }}
          price={price}
          sub={l.sold ? undefined : where ? t("pub.on_view", { place: l.place_name || where }) : t("pub.direct")}
          sale={l.sold ? "sold" : price ? "buy" : "ask"}
          buyHost={p.buyHost}
          place={where}
          code={l.code}
          source="label"
          here={!ended}
        />
      )}
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-hair border-line pt-5">
      <h2 className="font-display text-h3 font-extrabold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function Strip({ items }: { items: { key: string; href: string; image: string | null; title: string; sub?: string }[] }) {
  return (
    <ul className="grid grid-cols-3 gap-2.5">
      {items.slice(0, 6).map(it => (
        <li key={it.key}>
          <Link href={it.href} className="am-press group flex flex-col gap-1">
            <Mat src={it.image} alt={it.title} className="aspect-square w-full rounded-control" pad="p-1" />
            <span className="truncate font-ui text-caption font-semibold text-fg">{it.title}</span>
            {it.sub && <span className="-mt-1 truncate font-ui text-caption text-fg-3">{it.sub}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
