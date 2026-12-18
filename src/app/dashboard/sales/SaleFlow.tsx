"use client";
// Record a sale, one question at a time: which work, who bought it, how
// much, where it sold, and whether it's paid. Everything we already know
// (the work's price and currency, a venue's commission from a signed deal)
// is filled in, and anything else can wait with "I don't know yet".
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ImageOff, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { insertOnce, newId } from "@/lib/once";
import { Alert, Avatar, Button, ButtonLink, Input, Modal, Select, cn } from "@/components/ui";
import { formatPrice } from "@/components/public/PublicChrome";
import { formatDate, parseDecimal, typedDecimal } from "@/lib/format";
/** A typed amount as a number; NaN when empty, like parseFloat was, so the checks below stay as they were. */
const num = (v: string) => parseDecimal(v) ?? NaN;
import { CHANNELS, type Channel, CURRENCIES } from "./money";
import { useJourney } from "@/components/journey/JourneyProvider";
import { Burst } from "@/components/journey/Burst";
import { useT } from "@/lib/i18n";
import { fold } from "@/lib/fold";

export type FlowWork = { id: string; title: string; images?: string[] | null; price?: number | null; currency?: string | null; status?: string | null };
export type FlowClient = { id: string; name: string; email?: string | null };
type SignedDeal = { id: string; venue: string; commission: number | null; works: string[] };

type Step = "work" | "buyer" | "price" | "where" | "paid" | "check" | "done";
const STEPS: Step[] = ["work", "buyer", "price", "where", "paid", "check"];
/** How the money came (or will come). Same keys as Getting paid, plus "other". */
const HOW = ["bank_qr", "cash", "stripe", "bar", "revolut", "paypal", "other"] as const;
type How = typeof HOW[number];

type Props = {
  open: boolean; userId: string; defaultCurrency: string;
  works: FlowWork[]; clients: FlowClient[];
  /** Start with this work or collector already picked. */
  startWork?: string | null; startClient?: string | null;
  onClose: () => void; onSaved: () => void;
};

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function SaleFlow({ open, userId, defaultCurrency, works, clients, startWork, startClient, onClose, onSaved }: Props) {
  const [step, setStep] = useState<Step>("work");
  const [workId, setWorkId] = useState<string | null>(null);   // null = not picked, "" = not in Artomango
  const [clientId, setClientId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [unknownBuyer, setUnknownBuyer] = useState(false);
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [dealId, setDealId] = useState<string | null>(null);
  const [commission, setCommission] = useState("");
  const [paid, setPaid] = useState<boolean | null>(null);
  const [how, setHow] = useState<How | null>(null);
  const [date, setDate] = useState(today());
  const [deals, setDeals] = useState<SignedDeal[]>([]);
  const [find, setFind] = useState("");
  const [findBuyer, setFindBuyer] = useState("");
  const [saving, setSaving] = useState(false);
  // Ids picked once per sale, so tapping again on a bad connection
  // doesn't record the sale (or the new collector) twice.
  const ids = useRef({ sale: newId(), client: newId() });
  const [error, setError] = useState("");
  const [first, setFirst] = useState(false);
  const { win } = useJourney();
  const { t, locale } = useT();

  // Reset each time it opens, and load signed deals (works on show at a venue).
  useEffect(() => {
    if (!open) return;
    ids.current = { sale: newId(), client: newId() };
    setError(""); setSaving(false); setFind(""); setFindBuyer("");
    setWorkId(null); setClientId(startClient || null); setNewName(""); setNewEmail(""); setUnknownBuyer(false);
    setPrice(""); setCurrency(defaultCurrency); setChannel(null); setDealId(null); setCommission(""); setPaid(null); setHow(null); setDate(today());
    setStep("work");
    if (startWork && works.some(w => w.id === startWork)) pickWork(startWork, true);
    const sb = createClient();
    sb.from("deals").select("id, venue_id, artwork_ids, terms, contract_id").eq("artist_id", userId).eq("status", "signed").then(async ({ data, error: e }) => {
      if (e || !data?.length) { setDeals([]); return; }
      const venues = Array.from(new Set(data.map(d => d.venue_id)));
      const contracts = data.map(d => d.contract_id).filter(Boolean);
      const [{ data: ps }, { data: cs }] = await Promise.all([
        sb.from("profiles").select("id, full_name, venue_name").in("id", venues),
        contracts.length ? sb.from("contracts").select("id, venue_name, commission_pct").in("id", contracts) : Promise.resolve({ data: [] as { id: string; venue_name: string | null; commission_pct: number | null }[] }),
      ]);
      setDeals(data.map(d => {
        const p = (ps || []).find(x => x.id === d.venue_id);
        const c = (cs || []).find(x => x.id === d.contract_id);
        return {
          id: d.id, works: d.artwork_ids || [],
          venue: c?.venue_name || p?.venue_name || p?.full_name || "a venue",
          commission: c?.commission_pct ?? (d.terms as { commission?: number } | null)?.commission ?? null,
        };
      }));
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // A work picked before the deals loaded still gets its venue and commission.
  useEffect(() => {
    if (!workId || channel) return;
    const d = deals.find(x => x.works.includes(workId));
    if (d) { setChannel("venue"); setDealId(d.id); setCommission(d.commission != null ? String(d.commission) : ""); }
  }, [deals]); // eslint-disable-line react-hooks/exhaustive-deps

  const work = workId ? works.find(w => w.id === workId) || null : null;
  const dealFor = (id: string) => deals.find(d => d.works.includes(id));
  const client = clientId ? clients.find(c => c.id === clientId) || null : null;
  const buyerName = client?.name || newName.trim() || null;

  const available = useMemo(() => {
    const q = find.trim().toLowerCase();
    return works
      .filter(w => (w.status || "").toLowerCase() !== "sold")
      .filter(w => !q || fold(w.title).includes(fold(q)))
      .sort((a, b) => Number(!!dealFor(b.id)) - Number(!!dealFor(a.id)));
  }, [works, find, deals]); // eslint-disable-line react-hooks/exhaustive-deps

  const buyers = useMemo(() => {
    const q = findBuyer.trim().toLowerCase();
    return clients.filter(c => !q || fold(c.name).includes(fold(q)) || fold(c.email).includes(fold(q))).slice(0, 6);
  }, [clients, findBuyer]);

  // Sold through a signed deal: we already know where, so skip that question.
  const flow = dealId ? STEPS.filter(x => x !== "where") : STEPS;
  function go(s: Step) { setError(""); setStep(s); }
  const order = () => (flow.includes(step) ? flow : STEPS);
  function next() { const o = order(), i = o.indexOf(step); if (i < o.length - 1) go(o[i + 1]); }
  function back() { const o = order(), i = o.indexOf(step); if (i > 0) go(o[i - 1]); }

  function pickWork(id: string, quiet = false) {
    const w = works.find(x => x.id === id);
    setWorkId(id);
    if (w?.price != null) setPrice(String(w.price));
    if (w?.currency) setCurrency(w.currency.toUpperCase());
    const d = deals.find(x => x.works.includes(id));
    if (d) { setChannel("venue"); setDealId(d.id); setCommission(d.commission != null ? String(d.commission) : ""); }
    if (!quiet) go("buyer"); else setStep("buyer");
  }

  async function save() {
    if (saving || paid == null) return;
    const isPaid = paid;
    setSaving(true); setError("");
    const sb = createClient();
    let cid = clientId;
    if (!cid && newName.trim()) {
      const { data: c, error: e } = await insertOnce<{ id: string }>(sb, "clients", { id: ids.current.client, user_id: userId, name: newName.trim(), email: newEmail.trim() || null, status: "active" }, "id");
      if (e || !c) { setSaving(false); setError(t("sf.err_collector")); return; }
      cid = c.id;
    }
    const base = {
      user_id: userId, artwork_id: workId || null,
      buyer_name: buyerName, buyer_email: client?.email || newEmail.trim() || null,
      sale_price: num(price) || 0, currency, commission_percentage: num(commission) || 0,
      sale_date: date || today(), status: isPaid ? "Completed" : "Pending", payment_method: how,
    };
    let res = await insertOnce(sb, "sales", { ...base, id: ids.current.sale, client_id: cid, channel, deal_id: dealId }, "id");
    // Before the new fields exist, save the sale without them.
    if (res.error && /client_id|channel|deal_id/.test(res.error.message || "")) res = await insertOnce(sb, "sales", { ...base, id: ids.current.sale }, "id");
    if (res.error) { setSaving(false); setError(t("sf.err_save")); return; }
    // The database marks it sold (database/migrations/20261216_editions.sql);
    // a print of 20 stays for sale until its last copy. Fallback for a one-off
    // work if that trigger isn't there yet.
    if (isPaid && workId) {
      const { data: a } = await sb.from("artworks").select("*").eq("id", workId).maybeSingle();
      const w = a as { status: string | null; edition_total: number | null; edition_open?: boolean | null } | null;
      if (w && !((w.edition_total ?? 0) > 1) && !w.edition_open && (w.status || "").toLowerCase() !== "sold")
        await sb.from("artworks").update({ status: "sold" }).eq("id", workId).eq("user_id", userId);
    }
    if (isPaid) {
      const { count } = await sb.from("sales").select("id", { count: "exact", head: true }).eq("user_id", userId).ilike("status", "completed");
      setFirst((await win("first_sale")) && (count ?? 0) <= 1);
    } else setFirst(false);
    setSaving(false);
    setStep("done");
    onSaved();
  }

  // ── Screens ──
  let title = "", hint = "", body: React.ReactNode = null, footer: React.ReactNode = null;
  const backBtn = <Button variant="ghost" className="mr-auto" onClick={back} disabled={step === "work"}><ArrowLeft size={15} aria-hidden /> {t("sf.back")}</Button>;

  switch (step) {
    case "work":
      title = t("sf.which"); hint = deals.length ? t("sf.which_hint") : "";
      body = (
        <div className="flex flex-col gap-3">
          {works.length > 6 && (
            <div className="relative">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
              <Input value={find} onChange={e => setFind(e.target.value)} placeholder={t("sf.find_work")} className="pl-9" aria-label={t("sf.find_work")} />
            </div>
          )}
          {available.length === 0 ? (
            <p className="rounded-card bg-sunken p-4 font-ui text-body-sm text-fg-2">{works.length ? t("sf.no_match") : t("sf.no_works")}</p>
          ) : (
            <ul className="grid max-h-[46vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
              {available.map(w => {
                const d = dealFor(w.id);
                return (
                  <li key={w.id}>
                    <button type="button" onClick={() => pickWork(w.id)}
                      className={cn("flex w-full flex-col overflow-hidden rounded-card border-hair bg-surface text-left transition hover:border-ink hover:shadow-hard-1", workId === w.id ? "border-ink" : "border-line")}>
                      <span className="relative block aspect-square bg-sunken">
                        {w.images?.[0]
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img loading="lazy" decoding="async" src={w.images[0]} alt="" className="absolute inset-0 h-full w-full object-contain p-2" />
                          : <ImageOff size={20} aria-hidden className="absolute inset-0 m-auto text-fg-3" />}
                        {d && <span className="absolute left-1.5 top-1.5 rounded-pill border-hair border-ink bg-mango px-2 py-0.5 font-ui text-[11px] font-semibold text-on-mango">{t("sf.at", { venue: d.venue })}</span>}
                      </span>
                      <span className="flex flex-col p-2.5">
                        <span className="truncate font-ui text-body-sm font-semibold text-fg">{w.title}</span>
                        <span className="font-ui text-caption tabular-nums text-fg-3">{w.price != null ? formatPrice(w.price, w.currency) : t("sf.no_price")}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      );
      footer = <><span className="mr-auto" /><Button variant="ghost" onClick={() => { setWorkId(""); go("buyer"); }}>{t("sf.not_in")}</Button></>;
      break;

    case "buyer":
      title = t("sf.who"); hint = t("sf.who_hint");
      body = (
        <div className="flex flex-col gap-4">
          {clients.length > 0 && (
            <div className="flex flex-col gap-2">
              {clients.length > 6 && <Input value={findBuyer} onChange={e => setFindBuyer(e.target.value)} placeholder={t("sf.find_collector")} aria-label={t("sf.find_collector")} />}
              <ul className="flex flex-col gap-2">
                {buyers.map(c => (
                  <li key={c.id}>
                    <button type="button" aria-pressed={clientId === c.id} onClick={() => { setClientId(c.id); setNewName(""); setUnknownBuyer(false); go("price"); }}
                      className={cn("flex w-full items-center gap-3 rounded-card border-hair bg-surface px-3 py-2.5 text-left transition hover:border-ink", clientId === c.id ? "border-ink shadow-hard-1" : "border-line")}>
                      <Avatar name={c.name} size="sm" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-ui text-body-sm font-semibold text-fg">{c.name}</span>
                        {c.email && <span className="truncate font-ui text-caption text-fg-3">{c.email}</span>}
                      </span>
                      {clientId === c.id && <Check size={16} aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-col gap-2 rounded-card border-hair border-line p-3">
            <span className="font-ui text-label font-semibold text-fg">{clients.length ? t("sf.someone_new") : t("sf.their_name")}</span>
            <Input value={newName} onChange={e => { setNewName(e.target.value); setClientId(null); setUnknownBuyer(false); }} placeholder={t("sf.full_name")} aria-label={t("sf.new_name_aria")} />
            {newName.trim() && <Input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder={t("sf.email_opt")} aria-label={t("sf.email")} />}
          </div>
        </div>
      );
      footer = <>{backBtn}
        <Button variant="ghost" onClick={() => { setClientId(null); setNewName(""); setUnknownBuyer(true); go("price"); }}>
          {work && dealFor(work.id) ? t("sf.guest_at", { venue: dealFor(work.id)!.venue }) : t("sf.dont_know")}
        </Button>
        <Button variant="primary" disabled={!buyerName} onClick={next}>{t("sf.continue")} <ArrowRight size={15} aria-hidden /></Button></>;
      break;

    case "price":
      title = t("sf.how_much"); hint = work?.price != null ? t("sf.how_much_hint") : "";
      body = (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Input inputMode="decimal" value={price} onChange={e => setPrice(typedDecimal(e.target.value, locale))} placeholder="0" aria-label={t("sf.price")} className="!h-14 !font-display !text-h2 tabular-nums" />
          </div>
          <div className="w-28 shrink-0">
            <Select aria-label={t("sf.currency")} value={currency} onChange={e => setCurrency(e.target.value)} className="!h-14">
              {Array.from(new Set([currency, ...CURRENCIES])).map(c => <option key={c} value={c}>{c}</option>)}
            </Select>
          </div>
        </div>
      );
      footer = <>{backBtn}<Button variant="primary" disabled={price === "" || !(num(price) >= 0)} onClick={next}>{t("sf.continue")} <ArrowRight size={15} aria-hidden /></Button></>;
      break;

    case "where": {
      const d = workId ? dealFor(workId) : null;
      title = t("sf.where"); hint = d ? t("sf.where_hint", { venue: d.venue }) : "";
      const opt = (key: Channel, label: string, sub?: string, onPick?: () => void) => (
        <button key={key + label + (sub || "")} type="button" aria-pressed={channel === key && (!onPick || !!dealId)} onClick={onPick || (() => { setChannel(key); setDealId(null); setCommission(key === "venue" ? commission : ""); })}
          className={cn("flex items-center justify-between rounded-card border-hair px-4 py-3 text-left transition",
            channel === key && (key !== "venue" || !onPick === !dealId) ? "border-ink bg-mango-soft shadow-hard-1" : "border-line bg-surface hover:border-ink")}>
          <span className="flex flex-col">
            <span className="font-ui text-body font-semibold text-fg">{label}</span>
            {sub && <span className="font-ui text-caption text-fg-3">{sub}</span>}
          </span>
          <span aria-hidden className={cn("h-4 w-4 rounded-pill border-outline", channel === key && (key !== "venue" || !onPick === !dealId) ? "border-ink bg-ink" : "border-line-strong")} />
        </button>
      );
      body = (
        <div className="flex flex-col gap-2">
          {deals.filter(x => !workId || x.works.includes(workId) || !d).slice(0, 3).map(x => opt("venue", t("sf.at", { venue: x.venue }), x.commission != null ? t("sf.from_agreement_pct", { pct: x.commission }) : t("sf.from_agreement"),
            () => { setChannel("venue"); setDealId(x.id); setCommission(x.commission != null ? String(x.commission) : ""); }))}
          {CHANNELS.map(c => opt(c.key, t(c.label), t(c.hint)))}
          {channel === "venue" && !dealId && (
            <label className="mt-1 flex items-center gap-3 rounded-card bg-sunken p-3">
              <span className="flex-1 font-ui text-body-sm text-fg">{t("sf.their_share")}</span>
              <span className="w-20 shrink-0"><Input inputMode="decimal" value={commission} onChange={e => setCommission(typedDecimal(e.target.value, locale))} placeholder="0" className="text-right" aria-label={t("sf.share_aria")} /></span>
              <span className="font-ui text-body-sm text-fg-3">%</span>
            </label>
          )}
          {channel === "venue" && num(commission) > 0 && num(price) > 0 && (
            <p className="font-ui text-body-sm text-fg-2">{t("sf.you_keep", { amount: formatPrice(Math.round(num(price) * (1 - num(commission) / 100)), currency) })}</p>
          )}
        </div>
      );
      footer = <>{backBtn}
        <Button variant="ghost" onClick={() => { setChannel(null); setDealId(null); next(); }}>{t("sf.skip")}</Button>
        <Button variant="primary" disabled={!channel} onClick={next}>{t("sf.continue")} <ArrowRight size={15} aria-hidden /></Button></>;
      break;
    }

    case "paid": {
      title = t("sf.paid_q"); hint = t("sf.paid_hint");
      const choice = (on: boolean, label: string, pick: () => void) => (
        <button type="button" aria-pressed={on} onClick={pick}
          className={cn("flex h-14 items-center justify-between rounded-card border-hair px-4 text-left font-ui text-body font-semibold text-fg transition",
            on ? "border-ink bg-mango-soft shadow-hard-1" : "border-line bg-surface hover:border-ink")}>
          {label}
          <span aria-hidden className={cn("h-4 w-4 rounded-pill border-outline", on ? "border-ink bg-ink" : "border-line-strong")} />
        </button>
      );
      body = (
        <div className="flex flex-col gap-2">
          {choice(paid === true, t("sf.yes_paid"), () => setPaid(true))}
          {choice(paid === false, t("sf.not_yet"), () => setPaid(false))}
          {paid != null && (
            <div className="mt-2 flex flex-col gap-2">
              <span className="font-ui text-label font-semibold text-fg">{paid ? t("sf.how_paid") : t("sf.how_will")}</span>
              <div className="flex flex-wrap gap-2">
                {HOW.map(k => (
                  <button key={k} type="button" aria-pressed={how === k} onClick={() => setHow(how === k ? null : k)}
                    className={cn("rounded-pill border-hair px-3 py-1.5 font-ui text-body-sm transition",
                      how === k ? "border-ink bg-ink font-semibold text-on-inverse" : "border-line bg-surface text-fg hover:border-ink")}>
                    {t(`sf.how_${k}` as Parameters<typeof t>[0])}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="mt-2 flex items-center gap-3 rounded-card bg-sunken p-3">
            <span className="flex-1 whitespace-nowrap font-ui text-body-sm text-fg">{t("sf.sold_on")}</span>
            <span className="w-44 shrink-0"><Input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} aria-label={t("sf.date_aria")} /></span>
          </label>
        </div>
      );
      footer = <>{backBtn}<Button variant="primary" disabled={paid == null || (paid && !how)} onClick={next}>{t("sf.continue")} <ArrowRight size={15} aria-hidden /></Button></>;
      break;
    }

    case "check": {
      title = t("sf.check_q"); hint = t("sf.check_hint");
      const d = dealId ? deals.find(x => x.id === dealId) : null;
      const pct = num(commission) || 0;
      const keep = num(price) > 0 && pct > 0 ? formatPrice(Math.round(num(price) * (1 - pct / 100)), currency) : null;
      const where = d ? t("sf.at", { venue: d.venue }) + (pct ? t("sf.sold_at_pct", { pct }) : "")
        : channel ? t((CHANNELS.find(c => c.key === channel)?.label || "sf.skip") as Parameters<typeof t>[0]) + (channel === "venue" && pct ? t("sf.sold_at_pct", { pct }) : "")
        : t("sf.not_said");
      const rows: [string, string, Step][] = [
        [t("sf.r_work"), work?.title || t("sf.not_in_label"), "work"],
        [t("sf.r_buyer"), buyerName || (unknownBuyer && d ? t("sf.guest_at", { venue: d.venue }) : t("sf.not_said")), "buyer"],
        [t("sf.r_price"), formatPrice(num(price) || 0, currency), "price"],
        [t("sf.r_where"), where, d ? "paid" : "where"],
        [t("sf.r_paid"), (paid ? t("sf.r_paid_yes") : t("sf.r_paid_no")) + (how ? ` · ${t(`sf.how_${how}` as Parameters<typeof t>[0])}` : ""), "paid"],
        [t("sf.r_date"), formatDate(date || today(), locale), "paid"],
      ];
      body = (
        <div className="flex flex-col gap-3">
          <dl className="divide-y divide-line rounded-card border-hair border-line bg-surface">
            {rows.map(([k, v, s]) => (
              <div key={k} className="flex items-baseline gap-3 px-4 py-2.5">
                <dt className="w-24 shrink-0 font-ui text-caption text-fg-3">{k}</dt>
                <dd className="min-w-0 flex-1 font-ui text-body-sm font-semibold text-fg">{v}</dd>
                <button type="button" onClick={() => go(s)} className="shrink-0 font-ui text-caption font-semibold text-fg-2 underline underline-offset-2">{t("sf.change")}</button>
              </div>
            ))}
          </dl>
          {keep && <p className="font-ui text-body-sm text-fg-2">{t("sf.you_keep", { amount: keep })}</p>}
          {paid && work && <p className="font-ui text-caption text-fg-3">{t("sf.check_sold_note")}</p>}
          {saving && <p className="font-ui text-body-sm text-fg-3">{t("sf.saving")}</p>}
        </div>
      );
      footer = <>{backBtn}<Button variant="primary" disabled={saving} onClick={save}>{paid ? t("sf.save_sold") : t("sf.save_waiting")}</Button></>;
      break;
    }

    case "done":
      title = paid ? (first ? t("sf.first") : t("sf.sold")) : t("sf.saved"); hint = "";
      body = (
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <span className="relative grid h-24 w-24 place-items-center">
            {first && <Burst />}
            <span className="relative grid h-16 w-16 place-items-center rounded-pill border-outline border-ink bg-mango text-on-mango shadow-hard-2 animate-pop"><Check size={28} strokeWidth={3} aria-hidden /></span>
          </span>
          <p className="max-w-[40ch] font-ui text-body text-fg-2">
            {buyerName
              ? t("sf.done_work", { work: work?.title || t("sf.your_sale"), buyer: buyerName, price: formatPrice(num(price) || 0, currency) })
              : t("sf.done_work_nobuyer", { work: work?.title || t("sf.your_sale"), price: formatPrice(num(price) || 0, currency) })}
            {paid ? (work ? ` ${t("sf.marked_sold")}` : "") : ` ${t("sf.waiting")}`}
          </p>
          {unknownBuyer && <p className="font-ui text-caption text-fg-3">{t("sf.add_buyer_later")}</p>}
          {first && <p className="max-w-[40ch] font-ui text-body-sm text-fg-2">{t("sf.first_of_many")} {buyerName ? t("sf.in_sales_buyer") : t("sf.in_sales")}</p>}
        </div>
      );
      footer = <>
        {work && <ButtonLink variant="ghost" className="mr-auto" href={`/artwork/${work.id}/passport`}>{t("sf.certificate")}</ButtonLink>}
        <Button variant="secondary" onClick={() => { onClose(); setTimeout(() => window.dispatchEvent(new Event("sale-flow-again")), 50); }}>{t("sf.another")}</Button>
        <Button variant="primary" onClick={onClose}>{t("sf.done")}</Button>
      </>;
      break;
  }

  const at = order().indexOf(step);
  return (
    <Modal open={open} onClose={onClose} size="md" title={step === "done" ? "" : t("sf.title")} footer={footer}>
      <div className="flex flex-col gap-5">
        {step !== "done" && (
          <div className="flex gap-1" aria-hidden>
            {order().map((_, i) => <span key={i} className={cn("h-1 flex-1 rounded-pill", i < at ? "bg-ink" : i === at ? "bg-mango" : "bg-line")} />)}
          </div>
        )}
        {error && <Alert tone="bad">{error}</Alert>}
        <div className={cn("flex flex-col gap-1.5", step === "done" && "items-center text-center")}>
          <h2 className="font-display text-h2 leading-tight text-fg">{title}</h2>
          {hint && <p className="font-ui text-body-sm text-fg-2">{hint}</p>}
        </div>
        <div key={step} className="flex flex-col gap-3 animate-drop-in">{body}</div>
        {step !== "done" && step !== "work" && step !== "check" && (
          <p className="font-ui text-caption text-fg-3">
            {[work?.title || (workId === "" ? t("sf.not_in_label") : null), buyerName, price && formatPrice(num(price) || 0, currency)].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </Modal>
  );
}

