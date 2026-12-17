"use client";
// Guides: a handful of short how-tos, written by us (not a community feed),
// and a way to reach a person. Content lives in lib/guides.ts.
import { ChevronDown, Mail } from "lucide-react";
import { useT } from "@/lib/i18n";
import { GUIDES } from "@/lib/guides";
import { OPERATOR } from "@/lib/legal";

export default function GuidesPage() {
  const { t, locale } = useT();
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("settings.guides")}</h1>
        <p className="font-ui text-body text-fg-2">{t("guides.lead")}</p>
      </header>
      <div className="flex flex-col gap-3">
        {GUIDES.map(g => {
          const x = g[locale];
          return (
            <details key={x.id} id={x.id} className="group rounded-card border-hair border-line bg-surface">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-ui text-body font-semibold text-fg [&::-webkit-details-marker]:hidden">
                {x.title}
                <ChevronDown size={18} aria-hidden className="shrink-0 text-fg-3 transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-3 px-4 pb-5">
                <ol className="flex list-decimal flex-col gap-2 pl-5 font-ui text-body text-fg-2 marker:font-semibold marker:text-fg">
                  {x.steps.map((s, i) => <li key={i} className="pl-1">{s}</li>)}
                </ol>
                {x.note && <p className="border-l-2 border-line-strong pl-3 font-ui text-body-sm text-fg-2">{x.note}</p>}
              </div>
            </details>
          );
        })}
      </div>
      <a href={`mailto:${OPERATOR.email}`} className="am-press flex items-center gap-3 rounded-card border-hair border-line bg-surface px-4 py-4 hover:border-ink">
        <Mail size={18} aria-hidden className="shrink-0 text-fg-2" />
        <span className="flex flex-col">
          <span className="font-ui text-body font-semibold text-fg">{t("guides.ask")}</span>
          <span className="font-ui text-body-sm text-fg-2">{t("guides.ask_sub", { email: OPERATOR.email })}</span>
        </span>
      </a>
    </div>
  );
}
