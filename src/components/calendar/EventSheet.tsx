"use client";
// One date, opened (Dec 2026 testers: "the hang day can't be opened: no
// address, which works, contact or checklist"). A sheet, not a page: when
// and where (with directions), the café and the deal, the works going up,
// and a small bring-list for hang days that ticks off on this phone.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, MapPin, MessageCircle } from "lucide-react";
import { Sheet, cn } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { dealLink, loadDeals, type DealView } from "@/lib/deals";
import { sameName } from "@/lib/wish";
import { useT } from "@/lib/i18n";
import { TIME_ZONE } from "@/lib/format";

export type CalItem = {
  id: string; kind: "event" | "task" | "contract"; title: string; day: string; time: string | null;
  end?: string | null; where: string | null; tag: "deal" | "call" | "show" | "place" | "todo" | "mine";
  note?: string | null; contractId?: string | null; hang?: boolean;
};

/** Words that make a date a hang day, in both languages. */
const HANG = /(hang|install|pověš|instal|věšen)/i;
export const isHang = (i: Pick<CalItem, "title" | "hang">) => !!i.hang || HANG.test(i.title);

const BRING = ["cal.b.works", "cal.b.hooks", "cal.b.labels", "cal.b.tools", "cal.b.photo"] as const;

export function EventSheet({ item, me, onClose, onDelete }: {
  item: CalItem | null; me: string | null; onClose: () => void; onDelete?: (i: CalItem) => void;
}) {
  const { t, tn, locale } = useT();
  const [deal, setDeal] = useState<DealView | null | undefined>(undefined);
  const [address, setAddress] = useState<string | null>(null);
  const [done, setDone] = useState<string[]>([]);

  const id = item?.id;
  useEffect(() => {
    if (!item || !me) return;
    let live = true;
    setDeal(undefined); setAddress(null);
    try { setDone(JSON.parse(localStorage.getItem(`am_bring_${item.id}`) || "[]")); } catch { setDone([]); }
    (async () => {
      const sb = createClient();
      const [deals, contract] = await Promise.all([
        loadDeals(sb, me).catch(() => null),
        item.contractId ? sb.from("contracts").select("venue_name, venue_address").eq("id", item.contractId).maybeSingle().then(r => r.data as { venue_name: string | null; venue_address: string | null } | null) : Promise.resolve(null),
      ]);
      if (!live) return;
      const open = (deals || []).filter(d => d.status !== "declined" && d.status !== "withdrawn");
      // A date from a signed agreement knows its deal; a date written by hand
      // ("Hang day at Café Místo") finds it by the café's name.
      const text = sameName(`${item.title} ${item.where || ""}`);
      const found = (item.contractId && open.find(d => d.contract_id === item.contractId))
        || open.find(d => { const n = sameName(d.other?.full_name); return n.length > 2 && ` ${text} `.includes(` ${n} `); })
        || null;
      setDeal(found);
      setAddress(item.where || contract?.venue_address || (found?.other?.location ?? null));
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, me]);

  const lc = locale === "cs" ? "cs-CZ" : "en-GB";
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lc, { ...o, timeZone: TIME_ZONE }).format(new Date(`${iso}T12:00:00Z`));
  const tick = (k: string) => setDone(d => {
    const next = d.includes(k) ? d.filter(x => x !== k) : [...d, k];
    try { if (item) localStorage.setItem(`am_bring_${item.id}`, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });

  const hang = item ? isHang(item) || (!!deal && item.tag === "deal") : false;
  const place = deal?.other?.full_name || null;
  const maps = address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([place, address].filter(Boolean).join(", "))}` : null;

  return (
    <Sheet open={!!item} onClose={onClose} title={item?.title || ""}
      footer={item && (
        <div className="flex w-full flex-col gap-2">
          {deal && <Link href={dealLink(deal.id)} className="am-press flex h-12 w-full items-center justify-center gap-2 rounded-pill border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-1">
            <MessageCircle size={18} aria-hidden /> {t("cal.e.deal", { name: place || t("dl.a_venue") })}</Link>}
          {onDelete && (item.tag === "mine" || item.tag === "todo") && (
            <button type="button" onClick={() => onDelete(item)} className="h-10 font-ui text-label font-semibold text-fg-3 hover:text-bad">{t("cal.delete")}</button>
          )}
        </div>
      )}>
      {item && (
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex w-14 shrink-0 flex-col overflow-hidden rounded-control border-outline border-ink text-center shadow-hard-1">
              <span className="bg-mango py-0.5 font-ui text-[10px] font-bold uppercase leading-tight tracking-wide text-on-mango">{fmt(item.day, { month: "short" }).replace(".", "")}</span>
              <span className="bg-surface py-1 font-display text-[28px] font-extrabold leading-none tabular-nums">{Number(item.day.slice(8))}</span>
            </span>
            <span className="flex min-w-0 flex-col">
              <b className="font-ui text-body font-bold first-letter:uppercase">{fmt(item.day, { weekday: "long", day: "numeric", month: "long" })}</b>
              <span className="font-ui text-body-sm text-fg-2">
                {[item.time, item.end ? t("cal.until", { date: fmt(item.end, { day: "numeric", month: "short" }) }) : null, item.time || item.end ? null : t("cal.e.all_day")].filter(Boolean).join(" · ")}
              </span>
            </span>
          </div>

          {(address || place) && (
            <div className="flex items-start gap-3 rounded-card border-outline border-ink bg-surface p-3">
              <MapPin size={20} aria-hidden className="mt-0.5 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                {place && <b className="font-ui text-body-sm font-bold">{place}</b>}
                <span className="font-ui text-body-sm text-fg-2 [overflow-wrap:anywhere]">{address || t("cal.e.no_address")}</span>
              </span>
              {maps && <a href={maps} target="_blank" rel="noopener noreferrer" className="am-press shrink-0 self-center rounded-pill border-outline border-ink bg-surface px-3 py-1.5 font-ui text-caption font-bold">{t("cal.e.directions")}</a>}
            </div>
          )}

          {item.note && <p className="font-ui text-body-sm text-fg-2 [overflow-wrap:anywhere]">{item.note}</p>}

          {deal === undefined && !!me && <span className="h-20 animate-pulse rounded-card bg-sunken" aria-hidden />}

          {deal && deal.works.length > 0 && (
            <section className="flex flex-col gap-2" aria-labelledby="ev-works">
              <h3 id="ev-works" className="font-ui text-label font-bold uppercase tracking-wide text-fg-2">{tn(hang ? "cal.e.going_up" : "cal.e.works", deal.works.length)}</h3>
              <ul className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1">
                {deal.works.map(w => (
                  <li key={w.id} className="w-[30%] min-w-[96px] shrink-0 snap-start">
                    <Link href={`/dashboard/artworks/${w.id}`} className="am-press flex flex-col gap-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={w.images?.[0] || ""} alt="" loading="lazy" className="aspect-square w-full rounded-control border-outline border-ink bg-sunken object-cover" />
                      <span className="truncate font-ui text-caption font-semibold">{w.title}</span>
                      {w.width_cm && w.height_cm ? <span className="-mt-1 font-ui text-caption text-fg-3">{Number(w.width_cm)} × {Number(w.height_cm)} cm</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {hang && (
            <section className="flex flex-col gap-1" aria-labelledby="ev-bring">
              <h3 id="ev-bring" className="font-ui text-label font-bold uppercase tracking-wide text-fg-2">{t("cal.e.bring")}</h3>
              <ul className="flex flex-col">
                {BRING.map(k => {
                  const on = done.includes(k);
                  const label = k === "cal.b.works" ? tn("cal.b.works", Math.max(1, deal?.works.length || 1)) : t(k);
                  return (
                    <li key={k} className="flex items-center gap-2 border-b-hair border-line">
                      <button type="button" role="checkbox" aria-checked={on} onClick={() => tick(k)}
                        className="am-press flex min-h-11 flex-1 items-center gap-3 py-2 text-left">
                        <span aria-hidden className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-[6px] border-outline border-ink transition-colors duration-fast", on ? "bg-ink text-on-inverse" : "bg-surface")}>
                          {on && <Check size={15} strokeWidth={3} />}
                        </span>
                        <span className={cn("font-ui text-body-sm font-semibold", on && "text-fg-3 line-through")}>{label}</span>
                      </button>
                      {k === "cal.b.labels" && <Link href="/dashboard/labels" className="flex min-h-11 items-center gap-1 font-ui text-caption font-bold text-fg-2">{t("cal.e.print")} <ArrowRight size={14} aria-hidden /></Link>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}
