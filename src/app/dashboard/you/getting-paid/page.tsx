"use client";
// Settings › Getting paid (canvas K1): the ways a buyer can pay you, in the
// order they see them. Each one is a row with a switch; tapping it opens a
// sheet for its details. The money always goes straight to you.
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Banknote, CreditCard, Coffee, Link2, QrCode as QrIcon, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ListSection, NeverEmpty, RowIcon, Sheet, Skeleton, Switch, cn } from "@/components/ui";
import { useJourney } from "@/components/journey/JourneyProvider";
import { QrCode } from "@/components/labels/QrCode";
import { useT } from "@/lib/i18n";
import { type PayKind, PAY_KINDS, CZ_BANKS, cleanIban, czAccountOk, czIban, revtagOk, safeUrl, spd } from "@/lib/pay";

type Method = { kind: PayKind; enabled: boolean; position: number; config: Record<string, string> };
const ICON: Record<PayKind, typeof QrIcon> = { bank_qr: QrIcon, revolut: Wallet, paypal: CreditCard, stripe: Link2, bar: Coffee, cash: Banknote };
const field = "h-14 w-full rounded-control border-hair border-line bg-surface px-4 font-ui text-body text-fg outline-none focus:border-ink";

export default function GettingPaidPage() {
  const { t } = useT();
  const { toast } = useJourney();
  const [me, setMe] = useState<string | null>(null);
  const [rows, setRows] = useState<Method[] | null>(null);
  const [off, setOff] = useState(false);
  const [open, setOpen] = useState<PayKind | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setMe(user.id);
      const { data, error } = await sb.from("payment_methods").select("kind, enabled, position, config").eq("user_id", user.id);
      if (error) { setOff(true); setRows([]); return; }
      const have = new Map((data || []).map(m => [m.kind as PayKind, m as Method]));
      const list = PAY_KINDS.map((k, i) => have.get(k) || { kind: k, enabled: false, position: 100 + i, config: {} });
      setRows(list.sort((a, b) => a.position - b.position));
    });
  }, []);

  const ready = (m: Method) => {
    const c = m.config || {};
    switch (m.kind) {
      case "bank_qr": return !!(c.iban ? cleanIban(c.iban) : c.account && c.bank_code && czIban(c.account, c.bank_code));
      case "revolut": return !!((c.revtag && revtagOk(c.revtag)) || safeUrl(c.url));
      case "paypal": return !!c.me;
      case "stripe": return !!safeUrl(c.url);
      default: return true;
    }
  };

  async function persist(list: Method[]) {
    if (!me) return;
    setRows(list);
    const touched = list.filter(m => m.enabled || Object.keys(m.config || {}).length);
    const { error } = await createClient().from("payment_methods").upsert(
      touched.map((m, i) => ({ user_id: me, kind: m.kind, enabled: m.enabled, position: list.indexOf(m), config: m.config || {}, updated_at: new Date().toISOString() })),
      { onConflict: "user_id,kind" });
    if (error) toast({ title: t("pay.not_saved"), tone: "plain" });
  }

  function flip(m: Method, on: boolean) {
    if (on && !ready(m)) { setDraft(m.config || {}); setErr(""); setOpen(m.kind); return; }
    persist(rows!.map(x => (x.kind === m.kind ? { ...x, enabled: on } : x)));
  }

  function move(i: number, dir: -1 | 1) {
    const list = [...rows!]; const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    persist(list);
  }

  function saveSheet() {
    if (!open || !rows) return;
    const c: Record<string, string> = {};
    for (const [k, v] of Object.entries(draft)) if (v && v.trim()) c[k] = v.trim();
    const m = { ...rows.find(x => x.kind === open)!, config: c };
    if (open === "bank_qr" && !ready(m)) { setErr(t("pay.bank_bad")); return; }
    if ((open === "stripe") && !ready(m)) { setErr(t("pay.link_bad")); return; }
    if (open === "revolut" && c.url && !safeUrl(c.url)) { setErr(t("pay.link_bad")); return; }
    if (open === "revolut" && c.revtag && !revtagOk(c.revtag)) { setErr(t("pay.revtag_bad")); return; }
    if (!ready(m)) { setErr(t("pay.fill")); return; }
    persist(rows.map(x => (x.kind === open ? { ...m, enabled: true } : x)));
    setOpen(null);
    toast({ title: t("pay.saved"), tone: "ok" });
  }

  const sub = (m: Method) => {
    const c = m.config || {};
    if (!ready(m)) return t(`pay.${m.kind}_sub` as Parameters<typeof t>[0]);
    switch (m.kind) {
      case "bank_qr": return c.iban ? c.iban.replace(/(.{4})/g, "$1 ").trim() : `${c.account}/${c.bank_code}`;
      case "revolut": return c.revtag ? `@${c.revtag.replace(/^@/, "")}` : c.url;
      case "paypal": return `paypal.me/${c.me}`;
      case "stripe": return c.url.replace(/^https:\/\//, "");
      default: return t(`pay.${m.kind}_sub` as Parameters<typeof t>[0]);
    }
  };

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => { setDraft(d => ({ ...d, [k]: e.target.value })); setErr(""); };
  const previewIban = open === "bank_qr" ? (draft.iban ? cleanIban(draft.iban) : draft.account && draft.bank_code ? czIban(draft.account, draft.bank_code) : null) : null;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("pay.title")}</h1>
        <p className="font-ui text-body text-fg-2">{t("pay.line")}</p>
      </header>

      {off && <NeverEmpty title={t("pay.off")} body={t("pay.off_line")} />}

      {rows === null ? <Skeleton className="h-96 rounded-card" /> : !off && (
        <ListSection title={t("pay.order")}>
          {rows.map((m, i) => {
            const I = ICON[m.kind];
            return (
              <li key={m.kind} className="flex min-h-[68px] items-center gap-2 border-b-hair border-line px-3 py-2 last:border-b-0">
                <button type="button" onClick={() => { setDraft(m.config || {}); setErr(""); setOpen(m.kind); }} className="am-press flex min-w-0 flex-1 items-center gap-3 py-1 text-left">
                  <RowIcon tone={m.enabled ? "mango" : "plain"}><I size={18} aria-hidden /></RowIcon>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-ui text-body font-semibold text-fg">{t(`pay.${m.kind}` as Parameters<typeof t>[0])}</span>
                    <span className="truncate font-ui text-body-sm text-fg-3">{sub(m)}</span>
                  </span>
                </button>
                <span className="flex flex-col">
                  <button type="button" aria-label={t("pay.up")} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-6 w-7 place-items-center text-fg-3 hover:text-fg disabled:opacity-30"><ArrowUp size={14} aria-hidden /></button>
                  <button type="button" aria-label={t("pay.down")} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="grid h-6 w-7 place-items-center text-fg-3 hover:text-fg disabled:opacity-30"><ArrowDown size={14} aria-hidden /></button>
                </span>
                <Switch checked={m.enabled} onChange={v => flip(m, v)} label={t(`pay.${m.kind}` as Parameters<typeof t>[0])} />
              </li>
            );
          })}
        </ListSection>
      )}

      <p className="rounded-card bg-mango-soft px-4 py-3 font-ui text-body-sm text-fg-2">{t("pay.promise")}</p>

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? t(`pay.${open}` as Parameters<typeof t>[0]) : ""}
        description={open ? t(`pay.${open}_help` as Parameters<typeof t>[0]) : undefined}
        footer={<button type="button" onClick={saveSheet} className="am-press h-14 w-full rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-1">{t("pay.save")}</button>}>
        <div className="flex flex-col gap-3">
          {open === "bank_qr" && (<>
            <div className="grid grid-cols-[1fr_108px] gap-2">
              <label className="flex min-w-0 flex-col gap-1.5"><span className="px-1 font-ui text-label font-semibold text-fg">{t("pay.account")}</span>
                <input value={draft.account || ""} onChange={set("account")} inputMode="numeric" className={field} /></label>
              <label className="flex min-w-0 flex-col gap-1.5"><span className="px-1 font-ui text-label font-semibold text-fg">{t("pay.bank_code")}</span>
                <input value={draft.bank_code || ""} onChange={set("bank_code")} inputMode="numeric" maxLength={4} className={field} /></label>
            </div>
            {/* Checked as they type: which bank the code is, and whether the number adds up. */}
            {(() => {
              const acc = (draft.account || "").replace(/\s/g, ""); const code = (draft.bank_code || "").replace(/\D/g, "");
              const bank = code.length === 4 ? CZ_BANKS[code] : undefined;
              const bad = acc.replace(/\D/g, "").length >= 6 && !czAccountOk(acc);
              if (!bank && !bad && code.length !== 4) return null;
              return (
                <p role="status" className={cn("px-1 font-ui text-body-sm", bad ? "font-semibold text-bad" : "text-fg-2")}>
                  {bad ? t("pay.account_bad") : bank ? t("pay.bank_is", { bank }) : t("pay.bank_unknown")}
                </p>
              );
            })()}
            <label className="flex flex-col gap-1.5"><span className="px-1 font-ui text-label font-semibold text-fg-2">{t("pay.or_iban")}</span>
              <input value={draft.iban || ""} onChange={set("iban")} aria-label="IBAN" autoCapitalize="characters" className={field} /></label>
            {previewIban && (
              <div className="flex items-center gap-3 rounded-card bg-sunken p-3">
                <QrCode value={spd({ iban: previewIban, amount: 12500, currency: "CZK", vs: "1234567890", message: "Artomango" })} className="h-20 w-20 shrink-0" title="QR Platba" />
                <span className="font-ui text-body-sm text-fg-2">{t("pay.bank_preview")}</span>
              </div>
            )}
          </>)}
          {open === "revolut" && (<>
            <label className="flex flex-col gap-1.5"><span className="px-1 font-ui text-label font-semibold text-fg">{t("pay.revtag")}</span>
              <input value={draft.revtag || ""} onChange={set("revtag")} autoCapitalize="none" className={field} /></label>
            <span className="px-1 font-ui text-caption text-fg-3">{t("pay.or_link")}</span>
            <input value={draft.url || ""} onChange={set("url")} placeholder="https://revolut.me/…" inputMode="url" autoCapitalize="none" aria-label={t("gp.a_revolut")} className={field} />
          </>)}
          {open === "paypal" && <input value={draft.me || ""} onChange={set("me")} placeholder="paypal.me/…" aria-label="PayPal.me" autoCapitalize="none" className={field} />}
          {open === "stripe" && <input value={draft.url || ""} onChange={set("url")} placeholder="https://buy.stripe.com/…" inputMode="url" autoCapitalize="none" aria-label={t("gp.a_stripe")} className={field} />}
          {(open === "bar" || open === "cash") && <p className="font-ui text-body text-fg-2">{t(`pay.${open}_long` as Parameters<typeof t>[0])}</p>}
          {err && <p role="alert" className={cn("font-ui text-body-sm text-bad")}>{err}</p>}
        </div>
      </Sheet>
    </div>
  );
}
