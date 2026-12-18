"use client";
// One tap Sold (less manual work, PR 1). The artist says "It sold" once;
// the database function mark_sold (database/migrations/20261223_mark_sold.sql)
// records the sale and updates everything that used to be a separate chore:
// public page and label say Sold, offers and Places to ask drop the work,
// places showing it are told, the certificate is made when it was paid.
//
// The screen changes at once, Undo stays for a few seconds, then it is saved
// and a short note says what was updated.
import { useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";

export type SoldResult = {
  works: number; sales: string[]; paid: boolean; holds: number;
  offers: number; asks: number; told: string[]; certs: string[];
};
type Outcome = { ok: true; r: SoldResult } | { ok: false; why: "too_many" | "failed" };

export const SOLD_MAX = 10;

export async function markSoldNow(ids: string[], paid = true): Promise<Outcome> {
  const sb = createClient();
  const { data, error } = await sb.rpc("mark_sold", { p_work_ids: ids, p_paid: paid });
  if (!error && data) return { ok: true, r: { sales: [], told: [], certs: [], holds: 0, offers: 0, asks: 0, works: 0, paid, ...(data as Partial<SoldResult>) } };
  if (error && /too_many|10 works/i.test(`${error.hint || ""} ${error.message || ""}`)) return { ok: false, why: "too_many" };
  // Before 20261223_mark_sold.sql is run: mark the works sold as before.
  if (error && /mark_sold|schema cache|does not exist/i.test(error.message || "")) {
    const { error: e2 } = await sb.from("artworks").update({ status: "sold" }).in("id", ids);
    if (!e2) return { ok: true, r: { works: ids.length, sales: [], paid, holds: 0, offers: 0, asks: 0, told: [], certs: [] } };
  }
  return { ok: false, why: "failed" };
}

type T = ReturnType<typeof useT>;
/** What one tap Sold updated, as one short sentence. */
export function soldLines(r: SoldResult, t: T["t"], tn: T["tn"]): string[] {
  return [
    t("sold.done_page"),
    r.offers > 0 ? tn("sold.done_offers", r.offers) : null,
    r.told.length ? t("sold.done_told", { names: r.told.join(", ") }) : null,
    r.asks > 0 ? t("sold.done_asks") : null,
    r.certs.length ? tn("sold.done_cert", r.certs.length) : null,
    !r.paid ? t("sold.done_waiting") : null,
  ].filter(Boolean) as string[];
}
export function soldSummary(r: SoldResult, t: T["t"], tn: T["tn"]): string {
  const s = soldLines(r, t, tn).join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}

export function useMarkSold() {
  const { t, tn } = useT();
  const { later, toast } = useJourney();

  const summary = useCallback((r: SoldResult) => soldSummary(r, t, tn), [t, tn]);

  return useCallback((works: { id: string; title?: string | null }[], opts: {
    apply: () => void; revert: () => void; done?: (r: SoldResult) => void; paid?: boolean;
  }) => {
    if (!works.length) return;
    if (works.length > SOLD_MAX) { toast({ title: t("sold.too_many") }); return; }
    const paid = opts.paid ?? true;
    opts.apply();
    later({
      title: works.length === 1 ? t("sold.one_title", { title: works[0].title || t("works.untitled") }) : t("sold.many_title", { n: works.length }),
      body: t("sold.saving"),
      undo: opts.revert,
      commit: async () => {
        const res = await markSoldNow(works.map(w => w.id), paid);
        if (!res.ok) { opts.revert(); toast({ title: t(res.why === "too_many" ? "sold.too_many" : "sold.failed") }); return; }
        toast({
          tone: "ok",
          title: t(res.r.paid ? "sold.done_title" : "sold.done_title_waiting"),
          body: summary(res.r),
          action: { label: t("sold.add_buyer"), href: "/dashboard/sales" },
        });
        opts.done?.(res.r);
      },
    });
  }, [later, toast, t, summary]);
}
