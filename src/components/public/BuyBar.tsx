"use client";
// The bar pinned to the bottom of a public work page and the QR guest page
// (Main frames P2, G2, G3): price on the left, then ♡, Ask and Buy.
// Buy opens "How would you like it?" with the ways this artist accepts.
// Artomango takes no cut: the shop link is the artist's own.
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight, Heart, Link2, MessageSquare } from "lucide-react";
import { Sheet, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { buyHref, type BuySource } from "@/lib/buy";
import { track } from "@/lib/analytics";
import { AskSheet, type AskKind } from "./AskSheet";

// ── "Your art" shelf: hearts kept in this browser, no account (Y1, Y2) ──
const SHELF = "am_shelf";
type ShelfItem = { id: string; title: string; image?: string | null; href: string };
function readShelf(): ShelfItem[] {
  try { return JSON.parse(localStorage.getItem(SHELF) || "[]"); } catch { return []; }
}
export function useShelf(item: ShelfItem) {
  const [kept, setKept] = useState(false);
  useEffect(() => { setKept(readShelf().some(i => i.id === item.id)); }, [item.id]);
  const toggle = () => {
    const all = readShelf().filter(i => i.id !== item.id);
    const next = kept ? all : [item, ...all].slice(0, 100);
    try { localStorage.setItem(SHELF, JSON.stringify(next)); } catch { /* private mode: still flips */ }
    setKept(!kept);
  };
  return { kept, toggle };
}

// ── CZ | EN switch for public pages ─────────────────────────────────
export function LangSwitch({ className }: { className?: string }) {
  const { locale, setLocale } = useT();
  return (
    <div role="group" aria-label="Language" className={cn("inline-flex shrink-0 rounded-pill border-outline border-ink bg-surface p-0.5", className)}>
      {(["cs", "en"] as const).map(l => (
        <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)}
          className={cn("am-press h-8 rounded-pill px-3 font-ui text-caption font-bold transition-colors duration-fast",
            locale === l ? "bg-ink text-on-inverse" : "text-fg-2 hover:text-fg")}>
          {l === "cs" ? "CZ" : "EN"}
        </button>
      ))}
    </div>
  );
}

function Option({ icon, title, sub, href, onClick }: { icon: ReactNode; title: string; sub: string; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center text-fg">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="font-ui text-body font-semibold text-fg">{title}</span>
        <span className="font-ui text-body-sm text-fg-2">{sub}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-2" />
    </>
  );
  const cls = "am-press flex w-full items-center gap-2 rounded-card border-outline border-ink bg-surface px-3 py-3.5 hover:bg-sunken";
  // A plain link, not next/link: prefetching would count a tap.
  return href
    ? <a href={href} target="_blank" rel="noopener" onClick={onClick} className={cls}>{inner}</a>
    : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

export function BuyBar({ work, artist, price, sub, sale, buyHost, place, code, source, here }: {
  work: { id: string; title: string; image?: string | null; href: string };
  artist: { id: string; first: string };
  /** "35 000 Kč", or null for price on request. */
  price: string | null;
  sub?: string;
  /** What can be done: buy (has a price), ask only, or nothing (sold). */
  sale: "buy" | "ask" | "sold";
  buyHost?: string | null;
  place?: string;
  code?: string;
  source: BuySource;
  /** On the QR page: the guest stands in front of it. */
  here?: boolean;
}) {
  const { t } = useT();
  const shelf = useShelf(work);
  const [how, setHow] = useState(false);
  const [ask, setAsk] = useState<AskKind | null>(null);
  const where = source === "label" ? "label" : "site";

  function buy() {
    track("buy_click", { where });
    if (buyHost) setHow(true); else setAsk("buy");
  }

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-nav">
        <div className="pointer-events-auto mx-auto flex max-w-[720px] items-center gap-1.5 border-t-hair border-line bg-page/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:mb-4 sm:rounded-card sm:border-outline sm:border-ink sm:shadow-hard-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="whitespace-nowrap font-display text-h2 font-extrabold leading-none tabular-nums text-fg">
              {sale === "sold" ? t("pub.sold") : price || t("pub.on_request")}
            </span>
            {sub && <span className="truncate pt-1 font-ui text-caption text-fg-3">{sub}</span>}
          </div>
          <button type="button" onClick={shelf.toggle} aria-pressed={shelf.kept} aria-label={shelf.kept ? t("pub.kept") : t("pub.keep")}
            className="am-press grid h-12 w-11 shrink-0 place-items-center rounded-pill border-outline border-ink bg-surface">
            <Heart size={18} aria-hidden className={cn("transition-transform duration-fast", shelf.kept && "scale-110 fill-ink")} />
          </button>
          {sale !== "sold" && (
            <button type="button" onClick={() => setAsk("ask")}
              className="am-press h-12 shrink-0 rounded-pill border-outline border-ink bg-surface px-4 font-ui text-label font-semibold text-fg">
              {t("pub.ask")}
            </button>
          )}
          {sale === "buy" && (
            <button type="button" onClick={buy}
              className="am-press h-12 shrink-0 rounded-pill bg-ink px-5 font-ui text-label font-semibold text-on-inverse">
              {t("pub.buy")}
            </button>
          )}
        </div>
      </div>

      <Sheet open={how} onClose={() => setHow(false)}
        title={price ? `${work.title} · ${price}` : work.title}
        description={`${here ? t("pub.how_here") + " " : ""}${t("pub.how_title")}`}>
        <div className="flex flex-col gap-3 pb-2">
          {buyHost && (
            <Option icon={<Link2 size={20} aria-hidden />} title={t("pub.opt_shop", { first: artist.first })} sub={t("pub.opt_shop_sub", { host: buyHost })}
              href={buyHref(work.id, source, code)} onClick={() => { track("buy_click", { where, method: "link" }); setHow(false); }} />
          )}
          <Option icon={<MessageSquare size={20} aria-hidden />} title={t("pub.opt_tell", { first: artist.first })} sub={t("pub.no_payment")}
            onClick={() => { setHow(false); setAsk("buy"); }} />
          <p className="pt-1 font-ui text-caption text-fg-3">{t("pub.how_direct", { first: artist.first })}</p>
        </div>
      </Sheet>

      <AskSheet kind={ask} onClose={() => setAsk(null)} artistId={artist.id} artistFirst={artist.first}
        workId={work.id} title={work.title} place={place} code={code} where={where} />
    </>
  );
}
