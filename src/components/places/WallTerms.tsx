"use client";
// "What you're agreeing to" before an artist offers work to a wall.
// Testers (Dec 2026) couldn't tell who gets the café's % or what the
// agreement covers, so the plain terms sit folded next to every offer.
// Mirrors what AgreementSheet fills in: dates, sale or display only,
// the café's %, the artist brings and hangs the work. Nothing is binding
// until both sign that agreement.
import { ChevronDown, FileText } from "lucide-react";
import { durationText, useT } from "@/lib/i18n";
import { cn } from "@/components/ui";

export type WallTermsInput = { sells?: boolean | null; commission?: number | null; duration?: string | null; wall?: string | null } | null | undefined;

export function WallTerms({ terms, open, className }: { terms: WallTermsInput; open?: boolean; className?: string }) {
  const { t, locale } = useT();
  const d = terms || {};
  const rows: string[] = [];
  rows.push(d.duration ? t("terms.how_long", { d: durationText(locale, d.duration) }) : t("terms.how_long_open"));
  if (d.sells === false) rows.push(t("terms.display"));
  else if (d.sells && d.commission != null) rows.push(t("places.share_explain", { n: d.commission }));
  else rows.push(t("terms.sale"));
  rows.push(t("terms.hang"));
  rows.push(t("terms.care"));
  rows.push(t("terms.binding"));
  return (
    <details open={open} className={cn("group rounded-control border-hair border-line bg-sunken", className)}>
      <summary className="am-press flex cursor-pointer list-none items-center gap-2 px-3.5 py-3 font-ui text-body-sm font-semibold text-fg [&::-webkit-details-marker]:hidden">
        <FileText size={16} aria-hidden className="shrink-0 text-fg-2" />
        <span className="flex-1">{t("terms.title")}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 text-fg-2 transition-transform group-open:rotate-180" />
      </summary>
      <ul className="flex flex-col gap-1.5 px-3.5 pb-3.5 font-ui text-body-sm text-fg-2">
        {rows.map(r => <li key={r} className="flex gap-2"><span aria-hidden className="text-fg-3">·</span><span>{r}</span></li>)}
        <li className="flex gap-2 font-semibold text-fg"><span aria-hidden className="text-fg-3">·</span><span>{t("places.no_cut")}</span></li>
      </ul>
    </details>
  );
}
