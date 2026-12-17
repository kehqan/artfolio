"use client";
// Works on show: every work your public page shows, in its order, with the
// 1 to 3 starred ones that lead the page. Each row says what a visitor sees
// ("For sale · 12 500 Kč", "Reserved", "Ask for the price"), so this page,
// Works and the public page tell the same story (Dec 2026 testers: "Works
// for sale 0" here, "30 800 Kč on offer" in Works). Works the page doesn't
// show are listed below with the reason.
import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Skeleton, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { useKept, useRefresh } from "@/lib/kept";
import { formatMoney } from "@/lib/format";
import { isOnlyMe, readyForPublic } from "@/lib/visibility";
import { isForSaleNow, type SiteWork } from "@/lib/site";

type W = SiteWork & { visibility_online?: string | null; created_at?: string };
type State = { me: string; shown: W[]; off: { w: W; why: MessageKey }[]; stars: string[] };
const MAX_STARS = 3;

/** Why a work is not on the public page, or null when it is. */
function whyOff(w: W): MessageKey | null {
  const st = (w.status || "").toLowerCase();
  if (st === "archived") return "sw.off_archived";
  if (st === "concept" || st === "in_progress") return "sw.off_studio";
  if (isOnlyMe(w)) return "sw.off_only_me";
  if (!readyForPublic(w)) return w.images?.filter(Boolean).length ? "sw.off_details" : "sw.off_photo";
  return null;
}

export default function WorksOnShowPage() {
  const { t } = useT();
  const [s, setS] = useKept<State | null>("site:works", null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    const [{ data: works }, { data: store }] = await Promise.all([
      sb.from("artworks").select("id, title, images, price, currency, status, sale_method, width_cm, height_cm, visibility_online, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
      sb.from("store_artworks").select("artwork_id, sort_order, featured").eq("user_id", user.id).order("sort_order"),
    ]);
    const entries = (store || []) as { artwork_id: string; sort_order: number; featured: boolean }[];
    const order = new Map(entries.map((e, i) => [e.artwork_id, i]));
    const all = (works || []) as W[];
    // The public page's own order (lib/site.ts): saved order first, then newest.
    const shown = all.filter(w => !whyOff(w))
      .sort((a, b) => (order.has(a.id) ? order.get(a.id)! : 1e6) - (order.has(b.id) ? order.get(b.id)! : 1e6));
    const off = all.map(w => ({ w, why: whyOff(w) })).filter((x): x is { w: W; why: MessageKey } => !!x.why);
    setS({ me: user.id, shown, off, stars: entries.filter(e => e.featured && shown.some(w => w.id === e.artwork_id)).map(e => e.artwork_id) });
  }, [setS]);
  useRefresh("site:works", load);

  // Saved as the whole order at once, like the old editor did.
  async function save(next: State) {
    const before = s;
    setS(next); setBusy(true); setErr("");
    const sb = createClient();
    const { error: e1 } = await sb.from("store_artworks").delete().eq("user_id", next.me);
    const { error: e2 } = e1 ? { error: e1 } : await sb.from("store_artworks").insert(
      next.shown.map((w, i) => ({ user_id: next.me, artwork_id: w.id, sort_order: i, featured: next.stars.includes(w.id) })));
    setBusy(false);
    if (e1 || e2) { setErr(t("common.save_failed")); setS(before); }
  }

  const move = (id: string, by: -1 | 1) => {
    if (!s) return;
    const i = s.shown.findIndex(w => w.id === id), j = i + by;
    if (i < 0 || j < 0 || j >= s.shown.length) return;
    const shown = [...s.shown];
    [shown[i], shown[j]] = [shown[j], shown[i]];
    save({ ...s, shown });
  };
  const star = (id: string) => {
    if (!s) return;
    const on = s.stars.includes(id);
    if (!on && s.stars.length >= MAX_STARS) { setErr(t("sw.max_stars", { n: MAX_STARS })); return; }
    save({ ...s, stars: on ? s.stars.filter(x => x !== id) : [...s.stars, id] });
  };

  const forSale = useMemo(() => (s ? s.shown.filter(isForSaleNow).length : 0), [s]);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5 pb-24">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-display leading-none text-fg">{t("site.works")}</h1>
        <p className="font-ui text-body text-fg-2">
          {s ? t("sw.summary", { n: s.shown.length, sale: forSale }) : " "}
        </p>
      </header>
      {err && <Alert tone="bad">{err}</Alert>}
      <p className="font-ui text-body-sm text-fg-2">{t("sw.how", { n: MAX_STARS })}</p>

      {!s ? <Skeleton className="h-64 w-full" /> : s.shown.length === 0 ? (
        <Alert tone="info">{t("sw.none")} <Link href="/dashboard/artworks/new" className="font-semibold underline underline-offset-4">{t("sw.add")}</Link></Alert>
      ) : (
        <ol className="flex flex-col divide-y divide-line rounded-card border-outline border-ink bg-surface" aria-busy={busy}>
          {s.shown.map((w, i) => {
            const on = s.stars.includes(w.id);
            return (
              <li key={w.id} className="flex items-center gap-2 px-3 py-2.5">
                <Thumb src={w.images?.[0]} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-ui text-body font-semibold text-fg">{w.title || t("works.untitled")}</span>
                  <span className="font-ui text-body-sm text-fg-2">{visitorSees(w, t)}</span>
                  {isForSaleNow(w) && <span className="whitespace-nowrap font-ui text-body-sm font-semibold text-fg">{formatMoney(w.price, w.currency)}</span>}
                </span>
                <IconBtn label={on ? t("sw.unstar") : t("sw.star")} active={on} onClick={() => star(w.id)}><Star size={16} aria-hidden className={on ? "fill-ink" : ""} /></IconBtn>
                <IconBtn label={t("sw.up")} disabled={i === 0} onClick={() => move(w.id, -1)}><ArrowUp size={16} aria-hidden /></IconBtn>
                <IconBtn label={t("sw.down")} disabled={i === s.shown.length - 1} onClick={() => move(w.id, 1)}><ArrowDown size={16} aria-hidden /></IconBtn>
              </li>
            );
          })}
        </ol>
      )}

      {s && s.off.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-ui text-label font-semibold text-fg-2">{t("sw.off_title", { n: s.off.length })}</h2>
          <ul className="flex flex-col divide-y divide-line rounded-card border-hair border-line bg-surface">
            {s.off.map(({ w, why }) => (
              <li key={w.id}>
                <Link href={`/dashboard/artworks/${w.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-sunken">
                  <Thumb src={w.images?.[0]} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-ui text-body font-semibold text-fg">{w.title || t("works.untitled")}</span>
                    <span className="truncate font-ui text-body-sm text-fg-3">{t(why)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** What a visitor sees about buying this work, in the public page's own words. */
function visitorSees(w: W, t: (k: MessageKey, v?: Record<string, string | number>) => string) {
  const st = (w.status || "").toLowerCase();
  if (st === "sold") return t("site.sold");
  if (st === "reserved") return t("sw.reserved");
  if (w.sale_method === "not_for_sale") return t("pub.not_for_sale");
  if (isForSaleNow(w)) return t("sw.for_sale");
  return t("sw.no_price");
}

function Thumb({ src }: { src?: string | null }) {
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden border-hair border-line bg-sunken">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />}
    </span>
  );
}

function IconBtn({ label, onClick, disabled, active, children }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} disabled={disabled} onClick={onClick}
      className={cn("am-press grid h-11 w-11 shrink-0 place-items-center rounded-pill text-fg-2 hover:bg-sunken hover:text-fg disabled:opacity-30", active && "text-fg")}>
      {children}
    </button>
  );
}
