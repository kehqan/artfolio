"use client";
// A two- or three-way view switch: Grid | List, List | Map, Czech bank | Revolut.
// It changes how the same thing is shown; it never takes you somewhere else.
import type React from "react";
import { cn } from "./cn";

export function Segmented<T extends string>({ value, options, onChange, label, className }: {
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
  /** Read by screen readers: what the switch changes. */
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex rounded-pill border-hair border-line bg-sunken p-0.5", className)}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "am-press h-8 rounded-pill px-3.5 font-ui text-label font-semibold transition-[background-color,color,box-shadow] duration-fast",
              "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink",
              on ? "border-outline border-ink bg-surface text-fg shadow-hard-1" : "border-outline border-transparent text-fg-3 hover:text-fg",
            )}
          >
            {o.icon ? <><span aria-hidden className="grid place-items-center">{o.icon}</span><span className="sr-only">{o.label}</span></> : o.label}
          </button>
        );
      })}
    </div>
  );
}
