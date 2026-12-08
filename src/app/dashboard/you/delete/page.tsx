"use client";
// Delete your account (canvas frame X-DELETE): say plainly what goes and what
// stays, then one red button (it asks you to type DELETE). Deleting happens
// at once (delete_my_account); agreements signed by both sides stay with the
// other person, as the law asks.
import { Check, FileSignature, Trash2 } from "lucide-react";
import { DeleteAccount } from "@/components/DeleteAccount";
import { ListSection, Row, RowIcon } from "@/components/ui";
import { useT } from "@/lib/i18n";

export default function DeletePage() {
  const { t } = useT();
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] w-full max-w-[640px] flex-col gap-4">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("me.d.title")}</h1>
        <p className="font-ui text-body text-fg-2">{t("me.d.line")}</p>
      </header>
      <ListSection>
        <Row lead={<RowIcon><Trash2 size={18} aria-hidden /></RowIcon>} title={t("me.d.gone")} sub={t("me.d.gone_sub")} />
        <Row lead={<RowIcon><FileSignature size={18} aria-hidden /></RowIcon>} title={t("me.d.signed")} sub={t("me.d.signed_sub")} />
        <Row lead={<RowIcon><Check size={18} aria-hidden /></RowIcon>} title={t("me.d.others")} sub={t("me.d.others_sub")} />
      </ListSection>
      <p className="rounded-control bg-sunken px-4 py-3 font-ui text-body-sm text-fg-2">{t("me.d.final")}</p>
      <div className="mt-auto pt-6"><DeleteAccount big /></div>
    </div>
  );
}
