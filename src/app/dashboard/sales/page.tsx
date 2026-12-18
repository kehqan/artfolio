"use client";
// Sales: one calm number for the year, what's still waiting for payment,
// and every sale with what you keep after commission. Recording a sale is
// a short step-by-step flow; tapping a sale opens the full editor.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Download, Plus, ShieldCheck } from "lucide-react";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import { matches } from "@/lib/fold";
import { ArrowDown, ArrowUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Card, Chip, NeverEmpty, SearchField, Skeleton, cn } from "@/components/ui";
import { Mat } from "@/components/public/PublicChrome";
import { formatMoney as formatPrice, formatDate, formatTime } from "@/lib/format";
import { type Sale, channelLabel, fmtDay, isCompleted, isWaiting, mainCurrency, net, statusKey } from "./money";
import { SaleModal } from "./SaleModal";
import { SalesHeader } from "./SalesHeader";
import { type FlowClient, type FlowWork, SaleFlow } from "./SaleFlow";

type View = "year" | "all" | "waiting";
const PAGE = 25;
const yearOf = (d?: string | null) => (d || "").slice(0, 4);

export default function SalesPage() {
  const { t, tn, locale } = useT();
  const { later } = useJourney();
  const [certs, setCerts] = useState<Record<string, string>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [works, setWorks] = useState<FlowWork[]>([]);
  const [clients, setClients] = useState<FlowClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("year");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [edit, setEdit] = useState<Sale | null>(null);
  const [flow, setFlow] = useState<{ work?: string | null; client?: string | null } | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  // Laptop table: sort by date (newest first) or price.
  const [sort, setSort] = useState<{ by: "date" | "price"; desc: boolean }>({ by: "date", desc: true });

  const load = useCallback(async (me: string) => {
    const sb = createClient();
    const [s, a, c] = await Promise.all([
      sb.from("sales").select("*, artworks(id,title,images)").eq("user_id", me).order("sale_date", { ascending: false, nullsFirst: false }),
      sb.from("artworks").select("id,title,images,price,currency,status").eq("user_id", me).order("created_at", { ascending: false }),
      sb.from("clients").select("id,name,email").eq("user_id", me).order("name"),
    ]);
    if (s.error) setError(t("common.load_failed"));
    // Certificates (made when a sale is paid). Missing table = none yet.
    const cr = await sb.from("certificates").select("sale_id,number").eq("artist_id", me).is("revoked_at", null);
    if (!cr.error) setCerts(Object.fromEntries(((cr.data || []) as { sale_id: string; number: string }[]).map(c => [c.sale_id, c.number])));
    setSales((s.data || []) as Sale[]); setWorks((a.data || []) as FlowWork[]); setClients((c.data || []) as FlowClient[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (!user) { setLoading(false); return; }
      setUserId(user.id); load(user.id);
      const p = new URLSearchParams(window.location.search);
      if (p.get("new") === "1" || p.get("work") || p.get("client")) setFlow({ work: p.get("work"), client: p.get("client") });
    });
    const again = () => setFlow({});
    window.addEventListener("sale-flow-again", again);
    return () => window.removeEventListener("sale-flow-again", again);
  }, [load]);

  const currency = useMemo(() => mainCurrency([...sales, ...works]), [sales, works]);
  const thisYear = String(new Date().getFullYear());

  const year = useMemo(() => {
    const done = sales.filter(s => isCompleted(s) && yearOf(s.sale_date) === thisYear && (s.currency || currency).toUpperCase() === currency);
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => {
      const key = `${thisYear}-${String(i + 1).padStart(2, "0")}`;
      const value = done.filter(s => (s.sale_date || "").startsWith(key)).reduce((t, s) => t + (Number(s.sale_price) || 0), 0);
      return { key, label: new Date(Number(thisYear), i, 1).toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { month: "short" }).replace(".", ""), value, future: i > now.getMonth() };
    });
    return {
      total: done.reduce((t, s) => t + (Number(s.sale_price) || 0), 0),
      kept: done.reduce((t, s) => t + net(s), 0),
      count: done.length,
      months, max: Math.max(1, ...months.map(m => m.value)),
      other: sales.filter(s => isCompleted(s) && yearOf(s.sale_date) === thisYear).length - done.length,
      // Sales of a work that isn't in Works: said out loud, so this total and the Sold group in Works add up.
      outside: done.filter(s => !s.artwork_id).length,
    };
  }, [sales, currency, thisYear, locale]);

  const waiting = sales.filter(isWaiting);
  const waitingTotal = waiting.filter(s => (s.currency || currency).toUpperCase() === currency).reduce((t, s) => t + (Number(s.sale_price) || 0), 0);
  const buyerOf = (s: Sale) => (s.client_id && clients.find(c => c.id === s.client_id)?.name) || s.buyer_name || "";

  const q = search.trim();
  const rows = sales.filter(s => {
    if (view === "year" && yearOf(s.sale_date) !== thisYear) return false;
    if (view === "waiting" && !isWaiting(s)) return false;
    if (view !== "waiting" && isWaiting(s) && !q) return false; // already shown above
    if (!q) return true;
    return matches(q, s.artworks?.title, buyerOf(s), s.buyer_email, s.notes);
  }).sort((a, b) => {
    const d = sort.by === "price" ? (Number(a.sale_price) || 0) - (Number(b.sale_price) || 0) : String(a.sale_date || "").localeCompare(String(b.sale_date || ""));
    return sort.desc ? -d : d;
  });
  const live = rows.filter(s => statusKey(s.status) !== "cancelled" && (s.currency || currency).toUpperCase() === currency);
  const sumPrice = live.reduce((n, s) => n + (Number(s.sale_price) || 0), 0);
  const sumKeep = live.reduce((n, s) => n + net(s), 0);
  const sortBtn = (by: "date" | "price", label: string, right?: boolean) => (
    <button type="button" onClick={() => setSort(o => ({ by, desc: o.by === by ? !o.desc : true }))} aria-sort={sort.by === by ? (sort.desc ? "descending" : "ascending") : undefined}
      className={cn("inline-flex items-center gap-1 font-ui text-caption font-bold uppercase tracking-wide hover:text-fg", sort.by === by ? "text-fg" : "text-fg-3", right && "justify-end")}>
      {label}{sort.by === by && (sort.desc ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
    </button>
  );

  // "It arrived": sold, label Sold, certificate, in the export. Undo for a
  // few seconds; the database does the rest (sale_completed trigger).
  function markPaid(s: Sale) {
    if (!userId) return;
    setSales(list => list.map(x => (x.id === s.id ? { ...x, status: "Completed" } : x)));
    later({
      title: t("sales.arrived_toast", { title: s.artworks?.title || t("sales.a_work") }),
      body: s.public_code ? t("sales.arrived_body") : undefined,
      tone: "ok",
      undo: () => setSales(list => list.map(x => (x.id === s.id ? { ...x, status: s.status } : x))),
      commit: async () => {
        setPaying(s.id);
        const sb = createClient();
        const { error: e } = await sb.from("sales").update({ status: "Completed" }).eq("id", s.id).eq("user_id", userId);
        if (!e && s.artwork_id) await sb.from("artworks").update({ status: "sold" }).eq("id", s.artwork_id).eq("user_id", userId);
        setPaying(null);
        if (e) { setError(t("common.save_failed")); setSales(list => list.map(x => (x.id === s.id ? { ...x, status: s.status } : x))); return; }
        load(userId);
      },
    });
  }

  const record = () => setFlow({});

  // One CSV for the accountant: every sale, what was paid and what you kept.
  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["date", "work", "buyer", "price", "currency", "status", "channel", "commission_%", "you_keep"];
    const lines = sales.map(s => [s.sale_date, s.artworks?.title, buyerOf(s), s.sale_price, s.currency || currency, s.status, channelLabel(s.channel), s.commission_percentage ?? "", Math.round(net(s))].map(esc).join(","));
    const blob = new Blob(["\ufeff" + [head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `artomango-sales-${thisYear}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-5 lg:max-w-[1040px]">
      <SalesHeader tab="sales" line={loading ? "\u00a0" : year.count ? t("sales.year", { sum: formatPrice(year.total, currency) || "", works: tn("works.count", year.count) }) + (year.outside ? ` · ${tn("sales.outside", year.outside)}` : "") : t("sales.year_none")} />

      {error && <p role="alert" className="font-ui text-body-sm text-bad">{error}</p>}

      {loading ? (
        <div className="flex flex-col gap-4"><Skeleton className="h-48 rounded-card" /><Skeleton className="h-64 rounded-card" /></div>
      ) : sales.length === 0 ? (
        <NeverEmpty title={t("sales.empty_title")} body={t("sales.empty_body")}
          action={<Button variant="primary" className="am-press" onClick={record}><Plus size={16} aria-hidden /> {t("sales.record")}</Button>} />
      ) : (
        <>
          {/* Money that's on its way. */}
          {waiting.length > 0 && view !== "waiting" && (
            <section className="flex flex-col gap-3" aria-labelledby="waiting-h">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="waiting-h" className="font-display text-h3 text-fg">{t("sales.waiting")}</h2>
                {waitingTotal > 0 && <span className="font-ui text-body-sm tabular-nums text-fg-3">{t("sales.to_come", { sum: formatPrice(waitingTotal, currency) || "" })}</span>}
              </div>
              <Card padding="none" className="overflow-hidden border-ink bg-mango-soft">
                <ul className="divide-y divide-line">
                  {waiting.map(s => (
                    <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                      <button type="button" onClick={() => setEdit(s)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <Mat src={s.artworks?.images?.[0]} alt={s.artworks?.title || "Sale"} className="h-12 w-12 shrink-0 rounded-control" pad="p-1" />
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-ui text-body font-semibold text-fg">{s.artworks?.title || t("sl.not_in")}</span>
                          <span className="truncate font-ui text-body-sm text-fg-2">
                            {s.public_code
                              ? [s.buyer_name || s.buyer_email || t("sales.guest"), s.payment_method ? t(`pay.${s.payment_method}` as Parameters<typeof t>[0]) : "", s.buyer_claimed_at ? "" : s.reserved_until ? t("sales.held_until", { when: `${formatDate(s.reserved_until, locale)} ${formatTime(s.reserved_until, locale)}` }) : ""].filter(Boolean).join(" · ")
                              : [buyerOf(s) || t("sales.no_buyer"), fmtDay(s.sale_date, locale)].filter(Boolean).join(" · ")}
                          </span>
                          {s.buyer_claimed_at && <span className="mt-0.5 w-fit rounded-pill bg-ink px-2 py-0.5 font-ui text-caption font-bold text-on-inverse">{t("sales.says_paid")}</span>}
                        </span>
                      </button>
                      <span className="hidden font-ui text-body tabular-nums text-fg sm:block">{formatPrice(Number(s.sale_price) || 0, s.currency || currency)}</span>
                      <Button size="sm" variant="secondary" disabled={paying === s.id} onClick={() => markPaid(s)}>
                        <Check size={14} aria-hidden /> {paying === s.id ? t("common.one_moment") : s.public_code ? t("sales.arrived") : t("sales.mark_paid")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}

          <section className="flex flex-col gap-4" aria-label={t("sl.your_sales")}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-2" role="group">
                {(["year", "all", "waiting"] as View[]).map(v => (
                  <Chip key={v} selected={view === v} onClick={() => { setView(v); setShown(PAGE); }}>
                    {t(v === "year" ? "sales.f_year" : v === "all" ? "sales.f_all" : "sales.f_waiting")}{v === "waiting" && waiting.length ? ` · ${waiting.length}` : ""}
                  </Chip>
                ))}
              </div>
              {sales.length > 10 && <SearchField value={search} onChange={v => { setSearch(v); setShown(PAGE); }} placeholder={t("sl.search")} className="sm:w-72" />}
            </div>

            {rows.length === 0 ? (
              <p className="rounded-card bg-sunken px-4 py-6 text-center font-ui text-body-sm text-fg-2">
                {q ? t("sl.none_match") : view === "waiting" ? t("sl.none_waiting") : view === "year" ? t("sl.none_year") : t("sl.all_waiting")}
              </p>
            ) : (
              <Card padding="none" className="overflow-hidden">
                {/* Laptop: a real table, columns you can sort, totals at the foot (round 2 testers). */}
                <div className="hidden items-center gap-4 border-b-hair border-line bg-sunken px-4 py-2 lg:flex">
                  <span className="w-14 shrink-0" />
                  <span className="flex-1 font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("sl.col_work")}</span>
                  <span className="w-[170px] shrink-0 font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("sl.col_buyer")}</span>
                  <span className="w-[150px] shrink-0 font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("sl.col_where")}</span>
                  <span className="w-[120px] shrink-0">{sortBtn("date", t("sl.col_date"))}</span>
                  <span className="flex w-[130px] shrink-0 justify-end">{sortBtn("price", t("sl.col_price"), true)}</span>
                  <span className="w-[120px] shrink-0 text-right font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("sl.col_keep")}</span>
                </div>
                <ul className="divide-y divide-line">
                  {rows.slice(0, shown).map(s => {
                    const cur = s.currency || currency;
                    const fee = Number(s.commission_percentage) || 0;
                    const cancelled = statusKey(s.status) === "cancelled";
                    return (
                      <li key={s.id}>
                        <button type="button" onClick={() => setEdit(s)} className={cn("flex w-full items-center gap-4 px-4 py-3.5 text-left transition hover:bg-sunken", cancelled && "opacity-60")}>
                          <Mat src={s.artworks?.images?.[0]} alt={s.artworks?.title || "Sale"} className="h-14 w-14 shrink-0 rounded-control" pad="p-1" />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate font-ui text-body font-semibold text-fg">{s.artworks?.title || t("sl.not_in")}</span>
                            <span className="truncate font-ui text-body-sm text-fg-3 lg:hidden">
                              {[buyerOf(s) || t("sales.no_buyer"), channelLabel(s.channel, locale), fmtDay(s.sale_date, locale)].filter(Boolean).join(" · ")}
                            </span>
                            {certs[s.id] && !cancelled && (
                              <span className="flex items-center gap-1 font-ui text-caption font-semibold tabular-nums text-fg-2"><ShieldCheck size={13} aria-hidden /> {certs[s.id]}</span>
                            )}
                          </span>
                          <span className="hidden w-[170px] shrink-0 truncate font-ui text-body-sm text-fg-2 lg:block">{buyerOf(s) || t("sales.no_buyer")}</span>
                          <span className="hidden w-[150px] shrink-0 truncate font-ui text-body-sm text-fg-2 lg:block">{channelLabel(s.channel, locale) || "—"}</span>
                          <span className="hidden w-[120px] shrink-0 font-ui text-body-sm tabular-nums text-fg-2 lg:block">{fmtDay(s.sale_date, locale) || "—"}</span>
                          <span className="flex shrink-0 flex-col items-end gap-0.5 lg:w-[130px]">
                            <span className={cn("font-ui text-body font-semibold tabular-nums text-fg", cancelled && "line-through")}>{formatPrice(Number(s.sale_price) || 0, cur)}</span>
                            {cancelled ? <span className="font-ui text-caption text-fg-3">{t("sl.cancelled")}</span>
                              : isWaiting(s) ? <span className="font-ui text-caption text-warn">{t("sl.waiting")}</span>
                              : fee > 0 ? <span className="font-ui text-caption tabular-nums text-fg-3 lg:hidden">{t("sales.you_keep", { sum: formatPrice(Math.round(net(s)), cur) || "" })}</span> : null}
                          </span>
                          <span className="hidden w-[120px] shrink-0 text-right font-ui text-body-sm tabular-nums text-fg-2 lg:block">{cancelled ? "—" : formatPrice(Math.round(net(s)), cur)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {live.length > 1 && (
                  <div className="hidden items-center gap-4 border-t-outline border-ink px-4 py-3 lg:flex">
                    <span className="w-14 shrink-0" />
                    <span className="flex-1 font-ui text-body font-bold text-fg">{t("sl.total", { n: live.length })}</span>
                    <span className="w-[130px] shrink-0 text-right font-ui text-body font-bold tabular-nums text-fg">{formatPrice(sumPrice, currency)}</span>
                    <span className="w-[120px] shrink-0 text-right font-ui text-body font-bold tabular-nums text-fg">{formatPrice(Math.round(sumKeep), currency)}</span>
                  </div>
                )}
                {rows.length > shown && (
                  <div className="border-t-hair border-line px-4 py-3">
                    <Button variant="ghost" size="sm" onClick={() => setShown(n => n + PAGE)}>{t("sl.show_more", { n: rows.length - shown })}</Button>
                  </div>
                )}
              </Card>
            )}
          </section>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="primary" className="am-press h-14" onClick={record}><Plus size={18} aria-hidden /> {t("sales.record")}</Button>
            <Button variant="secondary" className="am-press h-14 shadow-hard-1" onClick={exportCsv}><Download size={18} aria-hidden /> {t("sales.export")}</Button>
          </div>
          <p className="rounded-card bg-sunken px-4 py-3 font-ui text-body-sm text-fg-2">{t("sales.note")}</p>
        </>
      )}

      {userId && (
        <>
          <SaleFlow open={!!flow} userId={userId} defaultCurrency={currency} works={works} clients={clients}
            startWork={flow?.work} startClient={flow?.client} onClose={() => setFlow(null)} onSaved={() => load(userId)} />
          <SaleModal open={!!edit} sale={edit} userId={userId} defaultCurrency={currency}
            artworks={works} clients={clients} onClose={() => setEdit(null)} onSaved={() => load(userId)} />
        </>
      )}
    </div>
  );
}
