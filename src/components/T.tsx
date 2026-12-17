"use client";
// Copy in the reader's language from a server component: <T k="nf.title" />.
import type { MessageKey } from "@/i18n/en";
import { useT } from "@/lib/i18n";

export function T({ k, vars }: { k: MessageKey; vars?: Record<string, string | number> }) {
  const { t } = useT();
  return <>{t(k, vars)}</>;
}
