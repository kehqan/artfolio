"use client";
// The one header for Sales, Collectors and Agreements (frames X-SALES,
// X-COLLECTORS, X-AGREEMENTS): "Sales", a line, and three segments that
// switch between the three lists. Each segment is its own page, so Back and
// links work; the switch itself feels like a tab.
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Segmented } from "@/components/ui";
import { useT } from "@/lib/i18n";

export type SalesTab = "sales" | "collectors" | "agreements";
const HREF: Record<SalesTab, string> = { sales: "/dashboard/sales", collectors: "/dashboard/clients", agreements: "/dashboard/contracts" };

export function SalesHeader({ tab, line, tabs = true }: { tab: SalesTab; line: ReactNode; tabs?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-display leading-none text-fg">{tabs ? t("sales.title") : t("sales.tab_agreements")}</h1>
        <p className="font-ui text-body text-fg-2">{line}</p>
      </header>
      {tabs && (
        <Segmented<SalesTab> label={t("sales.title")} value={tab} className="w-full [&>button]:flex-1"
          onChange={v => { if (v !== tab) router.push(HREF[v]); }}
          options={[{ value: "sales", label: t("sales.tab_sales") }, { value: "collectors", label: t("sales.tab_collectors") }, { value: "agreements", label: t("sales.tab_agreements") }]} />
      )}
    </>
  );
}
