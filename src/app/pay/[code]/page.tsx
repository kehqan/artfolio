"use client";
// The buyer's payment page /pay/<code> (Main frames K5-K8, P6). No account:
// the reservation code (10 letters; older ones 6) is the key. Shows how to pay the artist directly, the
// hold time, "I've paid", and the certificate once the artist confirms.
// Artomango never holds the money.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { LangSwitch, rememberHold } from "@/components/public/BuyBar";
import { QrCode } from "@/components/labels/QrCode";
import { ButtonLink, NeverEmpty, cn } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { I18nProvider, useT } from "@/lib/i18n";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { accountLine, ibanOf, paypalHref, safeUrl, spd, type Reservation } from "@/lib/pay";

export default function PayPage() {
  return <I18nProvider visitor><Pay /></I18nProvider>;
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1400); }); }}
      className="am-press flex w-full items-center justify-between gap-3 border-b-hair border-line py-3 text-left last:border-b-0">
      <span className="flex min-w-0 flex-col">
        <span className="font-ui text-caption text-fg-3">{label}</span>
        <span className="truncate font-ui text-body font-semibold tabular-nums text-fg">{value}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 font-ui text-caption font-semibold text-fg-2">
        {done ? <><Check size={14} aria-hidden /> {t("paypg.copied")}</> : <Copy size={16} aria-label={t("paypg.copy")} />}
      </span>
    </button>
  );
}

function Pay() {
  const { t, locale } = useT();
  const { code: raw } = useParams<{ code: string }>();
  const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const [r, setR] = useState<Reservation | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data } = await createClient().rpc("reservation", { p_code: code });
    const row = ((Array.isArray(data) ? data[0] : data) as Reservation) || null;
    if (row) { rememberHold(code, row.title); window.dispatchEvent(new Event("am-shelf")); }
    setR(row);
  }, [code]);
  useEffect(() => { load(); }, [load]);
  // Watch for the artist's "It arrived" while the page is open.
  useEffect(() => {
    if (!r || r.status !== "pending") return;
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [r, load]);

  async function act(action: "paid" | "cancel") {
    setBusy(true); setErr("");
    const { error } = await createClient().rpc("reservation_update", { p_code: code, p_action: action });
    setBusy(false); setSure(false);
    if (error) { setErr(t("buy.failed")); return; }
    load();
  }

  const top = (
    <header className="border-b-hair border-line bg-surface">
      <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between px-4"><Wordmark /><LangSwitch /></div>
    </header>
  );

  if (r === undefined) return <div className="min-h-screen bg-page">{top}<div className="mx-auto mt-8 h-64 max-w-[600px] animate-pulse rounded-card bg-sunken" /></div>;
  if (r === null) {
    return (
      <div className="min-h-screen bg-page">{top}
        <main className="mx-auto max-w-[640px] px-4 py-12">
          <NeverEmpty title={t("paypg.none")} body={t("paypg.none_line")} action={<ButtonLink href="/explore" variant="secondary">{t("paypg.explore")}</ButtonLink>} />
        </main>
      </div>
    );
  }

  const amount = formatMoney(r.price, r.currency) || "";
  const artist = r.artist_name || t("paypg.the_artist");
  const workHref = r.artist_username ? `/${r.artist_username}/${r.work_id}` : "/explore";
  const until = r.reserved_until ? `${formatDate(r.reserved_until, locale)} ${formatTime(r.reserved_until, locale)}` : "";
  const pending = r.status === "pending";
  const claimed = pending && !!r.buyer_claimed_at;
  const iban = r.method === "bank_qr" ? ibanOf(r.display) : null;
  const link = r.method === "revolut" || r.method === "stripe" ? safeUrl(r.display?.url) : r.method === "paypal" && r.display?.me ? paypalHref(r.display.me, r.price, r.currency) : null;
  const message = `${r.title}`.slice(0, 40);

  return (
    <div className="min-h-screen bg-page pb-16">{top}
      <main className="mx-auto flex max-w-[640px] flex-col gap-5 px-4 pt-6">
        <Link href={workHref} className="flex items-center gap-3">
          <span className="h-16 w-16 shrink-0 overflow-hidden rounded-control border-outline border-ink bg-sunken">
            {r.image && <img src={r.image} alt="" className="h-full w-full object-cover" />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-display text-h3 font-extrabold leading-tight text-fg">{r.title}</span>
            <span className="truncate font-ui text-body-sm text-fg-2">{artist} · <span className="tabular-nums">{amount}</span></span>
          </span>
        </Link>

        {/* Where things stand */}
        <section className={cn("rounded-card border-outline border-ink p-4 shadow-hard-1",
          r.status === "completed" ? "bg-mango" : r.status === "cancelled" ? "bg-sunken" : "bg-surface")}>
          <p className="font-ui text-caption font-bold uppercase tracking-wide text-fg-2">{t("paypg.code")} · <span className="tabular-nums tracking-[0.2em] text-fg">{code}</span></p>
          <h1 className="pt-1 font-display text-h2 font-extrabold leading-tight text-fg">
            {r.status === "completed" ? t("paypg.yours") : r.status === "cancelled" ? t("paypg.ended") : claimed ? t("paypg.claimed") : t("paypg.held")}
          </h1>
          <p className="pt-1 font-ui text-body text-fg-2">
            {r.status === "completed" ? t("paypg.yours_line", { artist })
              : r.status === "cancelled" ? t("paypg.ended_line")
              : claimed ? t("paypg.claimed_line", { artist })
              : t("paypg.held_line", { until })}
          </p>
          {r.status === "completed" && r.certificate && (
            <Link href={`/c/${r.certificate}`} className="am-press mt-3 inline-flex h-11 items-center gap-2 rounded-pill bg-ink px-4 font-ui text-label font-semibold text-on-inverse">
              <ShieldCheck size={18} aria-hidden /> {t("paypg.cert", { number: r.certificate })}
            </Link>
          )}
          {r.status === "cancelled" && (
            <Link href={workHref} className="am-press mt-3 inline-flex h-11 items-center rounded-pill border-outline border-ink bg-surface px-4 font-ui text-label font-semibold text-fg">{t("paypg.see_work")}</Link>
          )}
        </section>

        {/* How to pay */}
        {pending && !claimed && (
          <section className="flex flex-col gap-3">
            <h2 className="font-ui text-label font-bold text-fg">{t(`pay.${r.method}` as Parameters<typeof t>[0])}</h2>
            {r.method === "bank_qr" && iban && (
              <div className="rounded-card border-outline border-ink bg-surface p-4">
                <div className="mx-auto w-56 max-w-full"><QrCode value={spd({ iban, amount: r.price, currency: r.currency, vs: r.vs, message, name: r.display?.name })} title={t("pay.bank_qr")} /></div>
                <p className="pb-2 pt-3 text-center font-ui text-body-sm text-fg-2">{t("paypg.scan")}</p>
                <CopyLine label={t("pay.account")} value={accountLine(r.display)} />
                <CopyLine label={t("paypg.amount")} value={amount} />
                {r.vs && <CopyLine label={t("paypg.vs")} value={r.vs} />}
              </div>
            )}
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer"
                className="am-press flex h-14 items-center justify-center gap-2 rounded-pill bg-ink font-ui text-label font-semibold text-on-inverse">
                {t(`paypg.open_${r.method}` as Parameters<typeof t>[0], { amount })} <ExternalLink size={16} aria-hidden />
              </a>
            )}
            {r.method === "revolut" && <p className="font-ui text-body-sm text-fg-2">{t("paypg.revolut_note", { amount, code })}</p>}
            {r.method === "bar" && (
              <div className="rounded-card border-outline border-ink bg-surface p-5 text-center">
                <p className="font-display text-display font-extrabold tabular-nums tracking-[0.12em] text-fg">{code.length > 6 ? code.replace(/(.{5})(?=.)/g, "$1 ") : code}</p>
                <p className="pt-2 font-ui text-body text-fg-2">{t("paypg.bar_line", { amount })}</p>
              </div>
            )}
            {r.method === "cash" && <p className="rounded-card border-outline border-ink bg-surface p-4 font-ui text-body text-fg-2">{t("paypg.cash_line", { artist, amount })}</p>}
            <p className="font-ui text-caption text-fg-3">{t("paypg.direct", { artist })}</p>
          </section>
        )}

        {err && <p role="alert" className="font-ui text-body-sm font-semibold text-bad">{err}</p>}

        {pending && !claimed && r.method !== "cash" && (
          <div className="sticky bottom-0 -mx-4 border-t-hair border-line bg-page/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            <button type="button" disabled={busy} onClick={() => act("paid")}
              className="am-press h-14 w-full rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1 disabled:opacity-60">
              {t("paypg.paid")}
            </button>
          </div>
        )}
        {pending && (
          <button type="button" disabled={busy} onClick={() => (sure ? act("cancel") : setSure(true))}
            className="am-press h-11 self-center rounded-pill px-4 font-ui text-label font-semibold text-fg-2 hover:text-fg">
            {sure ? t("paypg.cancel_sure") : t("paypg.cancel")}
          </button>
        )}
      </main>
    </div>
  );
}
