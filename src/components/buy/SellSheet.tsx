"use client";
// "Sell it" on a work (AR-WORK): what a buyer needs, in the order it
// matters, each one line you can tap:
//   1. Price         – set or change it right here
//   2. How you're paid – from Getting paid (bank QR, Revolut, PayPal…)
//   3. Your own shop – optional: Buy opens your Etsy / site instead
// and one main button: "I sold it" (record the sale).
// Before, Sell it opened straight onto a box asking for a shop link, which
// read as if a link were the only way to sell.
import { useEffect, useState } from "react";
import { BadgeCheck, ChevronDown, Banknote, QrCode, ShoppingBag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Input, ListSection, Row, RowIcon, Sheet, cn } from "@/components/ui";
import { BuyLinkCard } from "./BuyLinkCard";
import { formatPrice } from "@/lib/artwork-stage";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

type Work = { id: string; user_id: string | null; price: number | null; currency: string | null };

export function SellSheet({ open, onClose, work, sellable, onPrice, onRecord, onSold, soldOut = false }: {
  open: boolean; onClose: () => void; work: Work; sellable: boolean;
  onPrice: (price: number | null, currency: string) => void; onRecord: () => void;
  /** One tap Sold: everything else updates by itself (components/sold/useMarkSold.ts). */
  onSold?: () => void; soldOut?: boolean;
}) {
  const { t } = useT();
  const [pricing, setPricing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [shop, setShop] = useState(false);
  const [pay, setPay] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) return;
    setPricing(!work.price); setDraft(work.price ? String(work.price) : ""); setErr(""); setShop(false);
    if (!work.user_id) return;
    createClient().from("payment_methods").select("kind,enabled,position").eq("user_id", work.user_id).eq("enabled", true).order("position")
      .then(({ data, error }) => setPay(error ? [] : ((data || []) as { kind: string }[]).map(m => m.kind)));
  }, [open, work.price, work.user_id]);

  const currency = work.currency || "CZK";
  const price = formatPrice(work.price, currency);

  async function savePrice() {
    const n = draft.trim() === "" ? null : Number(draft.replace(/\s/g, "").replace(",", "."));
    if (n != null && (!isFinite(n) || n < 0)) { setErr(t("sell.price_bad")); return; }
    setBusy(true); setErr("");
    const { error } = await createClient().from("artworks").update({ price: n, currency, updated_at: new Date().toISOString() }).eq("id", work.id);
    setBusy(false);
    if (error) { setErr(t("common.try_again")); return; }
    onPrice(n, currency);
    setPricing(false);
  }

  const payLine = pay === null ? "…" : pay.length ? Array.from(new Set(pay)).map(k => t(`pay.${k}` as MessageKey)).join(", ") : t("sell.pay_none");

  return (
    <Sheet open={open} onClose={onClose} title={t("work.sell")} description={t("sell.lead")}
      footer={
        // Sold in person, at a fair, to a friend: one tap and everything else
        // follows (less manual work, PR 1). Who and how much are optional.
        <div className="flex w-full flex-col gap-1.5">
          {onSold && !soldOut && (
            <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2" onClick={onSold}>
              <BadgeCheck size={18} aria-hidden /> {t("sold.it_sold")}
            </Button>
          )}
          <button type="button" onClick={onRecord} className="am-press h-11 w-full font-ui text-label font-semibold text-fg-2 underline-offset-4 hover:underline">
            {onSold && !soldOut ? t("sold.with_details") : t("sell.sold_it_outside")}
          </button>
        </div>
      }>
      <div className="flex flex-col gap-4">
        <ListSection>
          <Row lead={<RowIcon tone="mango"><Banknote size={18} aria-hidden /></RowIcon>}
            title={price || t("sell.set_price")} sub={price ? t("sell.price_sub") : t("sell.no_price_sub")}
            onClick={() => setPricing(v => !v)} />
          {pricing && (
            <li className="flex flex-col gap-2 px-4 pb-4">
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); savePrice(); }}>
                <label className="relative flex-1">
                  <span className="sr-only">{t("sell.price")}</span>
                  <Input inputMode="decimal" enterKeyHint="done" value={draft} placeholder="12 500"
                    onChange={e => setDraft(e.target.value.replace(/[^\d\s.,]/g, ""))} className="h-12 pr-12 text-body" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-label text-fg-3">{currency === "CZK" ? "Kč" : currency}</span>
                </label>
                <Button type="submit" variant="primary" className="h-12" disabled={busy}>{busy ? t("common.one_moment") : t("sell.save")}</Button>
              </form>
              {err && <p role="alert" className="font-ui text-body-sm text-bad">{err}</p>}
            </li>
          )}
          <Row lead={<RowIcon><QrCode size={18} aria-hidden /></RowIcon>}
            title={t("sell.pay")} sub={payLine} href="/dashboard/you/getting-paid" />
          <Row lead={<RowIcon><ShoppingBag size={18} aria-hidden /></RowIcon>}
            title={t("sell.shop")} sub={t("sell.shop_sub")}
            trail={<ChevronDown size={18} aria-hidden className={cn("text-fg-3 transition-transform", shop && "rotate-180")} />}
            chevron={false} onClick={() => setShop(v => !v)} />
        </ListSection>
        {shop && work.user_id && <BuyLinkCard workId={work.id} userId={work.user_id} sellable={sellable} />}
      </div>
    </Sheet>
  );
}
