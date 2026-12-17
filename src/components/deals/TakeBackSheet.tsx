"use client";
// Taking back an offer or request asks first (round 2 testers: one tap on
// "Stáhnout" withdrew it, and they read the word as "download").
import { Button, Sheet } from "@/components/ui";
import { useT } from "@/lib/i18n";

export function TakeBackSheet({ open, who, title, onClose, onConfirm }: {
  open: boolean; who: string; title: string; onClose: () => void; onConfirm: () => void;
}) {
  const { t } = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t("deal.takeback_q", { title })}
      description={t("deal.takeback_body", { who })}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>{t("deal.takeback_keep")}</Button>
          <Button variant="primary" className="flex-1" onClick={() => { onClose(); onConfirm(); }}>{t("deal.withdraw")}</Button>
        </div>
      } />
  );
}
