"use client";
// Delete your account (canvas frame X-DELETE): say plainly what goes and what
// stays, with your own numbers, offer a copy first, then one red button (it
// asks you to type DELETE). Deleting happens at once (delete_my_account);
// agreements signed by both sides stay with the other person, as the law asks.
// Round 2 testers: "it didn't say my sales, certificates and wall labels go
// too", so each of those has its own row and the copies are one tap away.
import { useEffect, useState } from "react";
import { Award, Check, Download, FileSignature, QrCode, Receipt, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DeleteAccount } from "@/components/DeleteAccount";
import { Button, ListSection, Row, RowIcon } from "@/components/ui";
import { useT } from "@/lib/i18n";

type Counts = { works: number; sales: number; clients: number; certs: number; labels: number };
const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

function download(name: string, head: string[], rows: unknown[][]) {
  const csv = "\ufeff" + [head.join(","), ...rows.map(r => r.map(esc).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function DeletePage() {
  const { t, tn } = useT();
  const [me, setMe] = useState<string | null>(null);
  const [n, setN] = useState<Counts | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setMe(user.id);
      const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
      const [works, sales, clients, certs, labels] = await Promise.all([
        count(sb.from("artworks").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
        count(sb.from("sales").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
        count(sb.from("clients").select("id", { count: "exact", head: true }).eq("user_id", user.id)),
        count(sb.from("certificates").select("number", { count: "exact", head: true }).eq("artist_id", user.id)),
        count(sb.from("wall_labels").select("id", { count: "exact", head: true }).eq("created_by", user.id)),
      ]);
      setN({ works, sales, clients, certs, labels });
    });
  }, []);

  async function copy(kind: "works" | "sales" | "clients") {
    if (!me || busy) return;
    setBusy(kind);
    const sb = createClient();
    if (kind === "works") {
      const { data } = await sb.from("artworks").select("title, year, medium, width_cm, height_cm, price, currency, status, images").eq("user_id", me).order("created_at");
      download("artomango-works.csv", ["title", "year", "medium", "width_cm", "height_cm", "price", "currency", "status", "photo"],
        (data || []).map(w => [w.title, w.year, w.medium, w.width_cm, w.height_cm, w.price, w.currency, w.status, (w.images as string[] | null)?.[0]]));
    } else if (kind === "sales") {
      const { data } = await sb.from("sales").select("sale_date, sale_price, currency, status, buyer_name, buyer_email, commission_percentage, payment_method, artworks(title)").eq("user_id", me).order("sale_date");
      download("artomango-sales.csv", ["date", "work", "buyer", "buyer_email", "price", "currency", "status", "commission_%", "paid_by"],
        (data || []).map(s => [s.sale_date, (s.artworks as { title?: string } | null)?.title, s.buyer_name, s.buyer_email, s.sale_price, s.currency, s.status, s.commission_percentage, s.payment_method]));
    } else {
      const { data } = await sb.from("clients").select("name, email, phone, notes").eq("user_id", me).order("name");
      download("artomango-collectors.csv", ["name", "email", "phone", "notes"], (data || []).map(c => [c.name, c.email, c.phone, c.notes]));
    }
    setBusy(null);
  }

  const num = (k: keyof Counts, key: Parameters<typeof tn>[0]) => (n ? tn(key, n[k]) : "");
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] w-full max-w-[640px] flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("me.d.title")}</h1>
        <p className="font-ui text-body text-fg-2">{t("me.d.line")}</p>
      </header>
      <ListSection>
        <Row lead={<RowIcon><Trash2 size={18} aria-hidden /></RowIcon>} title={t("me.d.gone")} sub={[num("works", "me.d.n_works"), t("me.d.gone_sub")].filter(Boolean).join(" · ")} />
        <Row lead={<RowIcon><Receipt size={18} aria-hidden /></RowIcon>} title={t("me.d.sales")} sub={[num("sales", "me.d.n_sales"), num("clients", "me.d.n_clients"), t("me.d.sales_sub")].filter(Boolean).join(" · ")} />
        <Row lead={<RowIcon><Award size={18} aria-hidden /></RowIcon>} title={t("me.d.certs")} sub={[num("certs", "me.d.n_certs"), t("me.d.certs_sub")].filter(Boolean).join(" · ")} />
        <Row lead={<RowIcon><QrCode size={18} aria-hidden /></RowIcon>} title={t("me.d.labels")} sub={[num("labels", "me.d.n_labels"), t("me.d.labels_sub")].filter(Boolean).join(" · ")} />
        <Row lead={<RowIcon><FileSignature size={18} aria-hidden /></RowIcon>} title={t("me.d.signed")} sub={t("me.d.signed_sub")} />
        <Row lead={<RowIcon><Check size={18} aria-hidden /></RowIcon>} title={t("me.d.others")} sub={t("me.d.others_sub")} />
      </ListSection>

      <section className="flex flex-col gap-2.5 rounded-card border-hair border-line bg-surface p-4" aria-labelledby="copy">
        <h2 id="copy" className="font-ui text-body font-semibold text-fg">{t("me.d.copy_title")}</h2>
        <p className="font-ui text-body-sm text-fg-2">{t("me.d.copy_line")}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!me || !!busy} onClick={() => copy("works")}><Download size={16} aria-hidden /> {t("me.d.copy_works")}</Button>
          <Button variant="secondary" disabled={!me || !!busy} onClick={() => copy("sales")}><Download size={16} aria-hidden /> {t("me.d.copy_sales")}</Button>
          <Button variant="secondary" disabled={!me || !!busy} onClick={() => copy("clients")}><Download size={16} aria-hidden /> {t("me.d.copy_clients")}</Button>
        </div>
      </section>

      <p className="rounded-control bg-sunken px-4 py-3 font-ui text-body-sm text-fg-2">{t("me.d.final")}</p>
      <div className="mt-auto pt-6"><DeleteAccount big /></div>
    </div>
  );
}
