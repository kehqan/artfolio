"use client";
// A work page on an artist's public site (Main frame P2): photos edge to
// edge, title and facts, the story, more by the artist, and the bar with
// price, ♡, Ask and Buy pinned to the bottom. Czech or English.
import { editionExtras, editionLine, workSize } from "@/lib/art-kind";
import { mediumText } from "@/lib/medium";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { Avatar, cn } from "@/components/ui";
import { Mat } from "@/components/public/PublicChrome";
import { BuyBar, LangSwitch } from "@/components/public/BuyBar";
import { ShelfChip } from "@/components/public/ShelfChip";
import { Gallery } from "@/components/public/Gallery";
import { I18nProvider, useT } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";
import { type SiteData, type SiteWork, isSoldWork, isVenueRole, siteOf } from "@/lib/site";

/** One place on the public "Where it has been" (database: public_journey). */
export type PublicStop = { place: string; city?: string | null; kind: string; from: string; to?: string | null; photo?: string | null };

export default function WorkPage(props: { data: SiteData; work: SiteWork; journey?: PublicStop[] }) {
  // The artist's site language first (Your site › Language), then the visitor's pick.
  const lang = siteOf(props.data.settings.site, props.data.profile.role).lang;
  return <I18nProvider prefer={lang ?? undefined} visitor><View {...props} /></I18nProvider>;
}

function View({ data, work: w, journey = [] }: { data: SiteData; work: SiteWork; journey?: PublicStop[] }) {
  const { t, tn, locale } = useT();
  const p = data.profile;
  const name = p.full_name || p.username;
  const first = (p.full_name || p.username || "").split(" ")[0];
  const site = `/${p.username}`;
  // Size, ⌀, weight and a set the same way as everywhere (lib/art-kind).
  const meta = [mediumText(w.medium, locale), workSize(w, locale), w.year].filter(Boolean).join(" · ");
  // The pill below already says "Edition of 40 · 12 left": then only signed / proofs here.
  const edLine = (w.edition_total ?? 0) > 1 ? editionExtras(w, locale).join(" · ") : editionLine(w, locale);
  const status = (w.status || "").toLowerCase();
  const sold = isSoldWork(w);
  const reserved = status === "reserved";
  const noSale = w.sale_method === "not_for_sale";
  const onRequest = w.sale_method === "price_on_request";
  const price = noSale ? t("pub.not_for_sale") : reserved ? t("pub.reserved") : onRequest || !(Number(w.price) > 0) ? null : formatMoney(w.price, w.currency);
  const canBuy = !sold && !reserved && !noSale && !onRequest && w.price != null;
  const more = data.works.filter(x => x.id !== w.id && x.images?.[0]).slice(0, 6);
  // Came through one of the artist's promotion links (/p/CODE): an ask then
  // tells the artist which one worked. Kept for this work while browsing.
  const [via, setVia] = useState<string | undefined>();
  useEffect(() => {
    const key = `am_via_${w.id}`;
    const q = new URLSearchParams(window.location.search).get("via")?.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    try { if (q) sessionStorage.setItem(key, q); setVia(q || sessionStorage.getItem(key) || undefined); } catch { setVia(q || undefined); }
  }, [w.id]);
  const month = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { month: "long", year: "numeric" });

  return (
    <div className="min-h-screen bg-page pb-32 text-fg">
      <header className="mx-auto flex h-14 max-w-[1080px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link href={site} className="am-press inline-flex min-w-0 items-center gap-1 font-ui text-label font-semibold text-fg-2 hover:text-fg">
          <ChevronLeft size={18} aria-hidden className="shrink-0" /> <span className="truncate">{name}</span>
        </Link>
        <LangSwitch />
      </header>

      <main className="mx-auto grid max-w-[1080px] gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12 md:px-6 md:pt-6">
        <div className="am-push-in md:sticky md:top-6 md:self-start">
          <Gallery images={w.images || []} alt={w.title} className="aspect-[4/5] md:aspect-square" />
        </div>

        <div className="flex min-w-0 flex-col gap-6 px-4 md:px-0">
          <div className="flex flex-col gap-2">
            <Link href={site} className="self-start font-ui text-body-sm font-semibold text-fg-2 hover:text-fg">{name}</Link>
            <h1 className="text-balance font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.01em] text-fg sm:text-display">{w.title}</h1>
            {meta && <p className="font-ui text-body text-fg-2">{meta}</p>}
            {(edLine || w.series) && <p className="font-ui text-body-sm text-fg-2">{(([edLine, w.series && t("pub.series", { name: w.series })].filter(Boolean).join(" · ")) as string).replace(/^./, c => c.toLocaleUpperCase())}</p>}
            {(w.edition_total ?? 0) > 1 && (
              <p className="self-start rounded-pill border-outline border-ink bg-mango-soft px-3 py-1 font-ui text-label font-bold">
                {sold ? t("pub.edition_gone", { of: w.edition_total! }) : tn("pub.edition_left", Math.max(1, w.edition_total! - (w.editions_sold ?? 0)), { of: w.edition_total! })}
              </p>
            )}
          </div>

          {w.description && <p className="whitespace-pre-line font-ui text-body text-fg">{w.description}</p>}

          {journey.length > 0 && (
            <section className="flex flex-col border-t-hair border-line pt-5">
              <h2 className="mb-3 font-display text-h3 font-extrabold text-fg">{t("pr.pub_title")}</h2>
              <ol className="flex flex-col">
                {journey.map((j, i) => (
                  <li key={i} className="flex gap-3.5">
                    <div className="flex w-12 shrink-0 flex-col items-center">
                      {j.photo
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={j.photo} alt="" loading="lazy" className="h-12 w-12 rounded-control border-outline border-ink object-cover" />
                        : <span className="grid h-12 w-12 place-items-center"><span className={cn("h-3.5 w-3.5 rounded-pill border-2 border-ink", i === 0 ? "bg-mango" : "bg-surface")} /></span>}
                      {i < journey.length - 1 && <span className="min-h-3 w-0.5 flex-1 bg-line" />}
                    </div>
                    <p className="flex-1 pb-4 pt-1.5 font-ui text-body text-fg">
                      <b className="font-semibold">{j.kind === "wall" ? t("pr.pub_wall", { place: j.place }) : j.place}</b>{j.city ? `, ${j.city}` : ""}
                      <span className="block font-ui text-caption text-fg-3">
                        {j.kind === "wall" && (!j.to || j.to >= new Date().toISOString().slice(0, 10)) ? t("pr.pub_since", { date: month(j.from) }) : month(j.from)}
                      </span>
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {more.length > 0 && (
            <section className="flex flex-col gap-3 border-t-hair border-line pt-5">
              <h2 className="font-display text-h3 font-extrabold text-fg">{t("pub.more_by", { first })}</h2>
              <ul className="grid grid-cols-3 gap-2.5">
                {more.map(m => (
                  <li key={m.id}>
                    <Link href={`${site}/${m.id}`} className="am-press flex flex-col gap-1">
                      <Mat src={m.images?.[0]} alt={m.title} className="aspect-square w-full" pad="p-1" />
                      <span className="truncate font-ui text-caption font-semibold text-fg">{m.title}</span>
                      {!isSoldWork(m) && m.price != null && m.sale_method !== "not_for_sale" && m.sale_method !== "price_on_request" && (
                        <span className="-mt-1 font-ui text-caption tabular-nums text-fg-3">{formatMoney(m.price, m.currency)}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex items-center gap-3 border-t-hair border-line pt-5">
            <Avatar name={name} src={p.avatar_url || undefined} size="md" />
            <div className="flex min-w-0 flex-1 flex-col">
              <Link href={site} className="truncate font-ui text-body font-semibold text-fg hover:underline">{name}</Link>
              <span className="truncate font-ui text-caption text-fg-3">{[p.location, data.followers ? tn("pub.followers", data.followers) : ""].filter(Boolean).join(" · ")}</span>
            </div>
            <Link href={site} className="am-press inline-flex h-11 shrink-0 items-center rounded-pill border-outline border-ink bg-surface px-4 font-ui text-label font-semibold text-fg">
              {t("pub.all_works")}
            </Link>
          </div>

          <p className="font-ui text-caption text-fg-3">{t("pub.footer")}</p>
        </div>
      </main>

      <ShelfChip />
      {!isVenueRole(p.role) && (
        <BuyBar
          work={{ id: w.id, title: w.title, image: w.images?.[0] || null, href: `${site}/${w.id}` }}
          artist={{ id: p.id, first }}
          price={price}
          sub={canBuy ? t("pub.direct") : undefined}
          sale={sold ? "sold" : canBuy ? "buy" : "ask"}
          buyHost={canBuy ? data.buy?.[w.id] : null}
          via={via}
          source="site"
        />
      )}
    </div>
  );
}
