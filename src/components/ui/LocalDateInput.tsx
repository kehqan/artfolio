"use client";
// A date or time box that always reads the local way. The browser's own box
// follows the phone's or computer's language (an English laptop shows
// 12/17/2026 and 2:30 PM, even in the Czech app), so the native box stays for
// tapping and picking, its own text is hidden, and our text sits on top:
// "17. 12. 2026" and "14:30" in Czech, "17 Dec 2026" and "14:30" in English.
import { forwardRef, type InputHTMLAttributes } from "react";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { cn } from "./cn";

export const LocalDateInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function LocalDateInput(
  { className, type, value, ...props },
  ref,
) {
  const { locale } = useT();
  const v = value == null ? "" : String(value);
  const shown = v
    ? (type === "date" ? formatDate(v, locale) : v.slice(0, 5))
    : (type === "date" ? (locale === "cs" ? "dd. mm. rrrr" : "dd mmm yyyy") : "--:--");
  return (
    <span className="relative block w-full">
      <input
        ref={ref}
        type={type}
        value={value}
        className={cn(className, "text-transparent [&::-webkit-datetime-edit]:opacity-0")}
        {...props}
      />
      <span aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-3 flex items-center font-ui text-control", v ? "text-fg" : "text-fg-3")}>
        {shown}
      </span>
    </span>
  );
});
