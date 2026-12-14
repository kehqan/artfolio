"use client";
// One line on a work's page that says where the work stands: on a show,
// sold, ready to place, or what is still missing before places can say yes.
// Also shown in the admin widget library (/admin/widgets).
import Link from "next/link";
import { BadgeCheck, Check, ChevronRight, MapPin } from "lucide-react";
import { asDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { needText } from "@/lib/places";

export type OnShow = { venue: string; until: string | null; contract: string };

export function WorkStatusLine({ onShow, sold, missing, finishHref }: {
  onShow: OnShow | null; sold: boolean; missing: string[]; finishHref: string;
}) {
  const { t, locale } = useT();
  if (onShow) return (
    <Link href={`/dashboard/contracts/${onShow.contract}`} className="am-press flex items-center gap-2.5 rounded-control bg-mango-soft px-4 py-3 font-ui text-body-sm font-semibold text-fg">
      <MapPin size={18} aria-hidden className="shrink-0" /> {t("aw.on_show", { place: onShow.venue })}
      {onShow.until && <span className="font-normal text-fg-2">· {t("aw.until", { date: asDate(onShow.until).toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", { day: "numeric", month: locale === "cs" ? "numeric" : "short" }) })}</span>}
    </Link>
  );
  if (sold) return <p className="flex items-center gap-2.5 rounded-control bg-sunken px-4 py-3 font-ui text-body-sm font-semibold text-fg"><BadgeCheck size={18} aria-hidden /> {t("aw.sold")}</p>;
  if (missing.length === 0) return <p className="flex items-center gap-2.5 rounded-control bg-ok-well px-4 py-3 font-ui text-body-sm font-semibold text-fg"><Check size={18} aria-hidden className="text-ok" /> {t("aw.ready")}</p>;
  return (
    <Link href={finishHref} className="am-press flex items-center gap-2.5 rounded-control bg-mango-soft px-4 py-3 font-ui text-body-sm text-fg">
      <span className="min-w-0 flex-1"><b className="font-semibold">{t("aw.almost")}</b> {t("aw.add_missing", { what: needText(missing, t, locale) })}</span>
      <ChevronRight size={18} aria-hidden className="shrink-0" />
    </Link>
  );
}
