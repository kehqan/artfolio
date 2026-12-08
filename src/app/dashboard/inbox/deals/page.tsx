"use client";
// All deals (handoff AR-DEALS), one level below Inbox: every offer and
// request, with its 4-step track and only the buttons that make sense now.
import { useRouter } from "next/navigation";
import { DealsPanel } from "@/components/deals/DealsPanel";
import { useT } from "@/lib/i18n";

export default function DealsPage() {
  const router = useRouter();
  const { t } = useT();
  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4">
      <h1 className="font-display text-h1 text-fg">{t("deals.title")}</h1>
      <DealsPanel onOpenChat={id => router.push(`/dashboard/inbox?c=${id}`)} />
    </div>
  );
}
