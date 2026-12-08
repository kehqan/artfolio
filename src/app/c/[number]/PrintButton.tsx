"use client";
import { Printer } from "lucide-react";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()}
      className="am-press inline-flex h-11 items-center gap-2 rounded-pill border-outline border-ink bg-surface px-4 font-ui text-label font-semibold text-fg print:hidden">
      <Printer size={16} aria-hidden /> {label}
    </button>
  );
}
