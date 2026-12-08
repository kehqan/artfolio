// Never an empty page and never a dead end (docs/ux handoff, section 7).
//   First time: an example of the result, one sentence, one button.
//   No match:   say what's missing, show the nearest, offer to widen.
import type { ReactNode } from "react";
import { cn } from "./cn";

export function NeverEmpty({ example, exampleLabel = "Example", title, body, action, secondary, nearest, widen, className }: {
  /** A faded, dashed preview of what will appear here. */
  example?: ReactNode;
  exampleLabel?: string;
  title: ReactNode;
  body?: ReactNode;
  /** The one button. */
  action?: ReactNode;
  secondary?: ReactNode;
  /** No match: the closest real things, already useful. */
  nearest?: ReactNode;
  /** No match: chips that widen the search. */
  widen?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {example && (
        <div className="relative rounded-card border-outline border-dashed border-line-strong bg-surface p-3 opacity-70" aria-hidden>
          <span className="absolute right-3 top-3 rounded-pill border-hair border-line bg-sunken px-2 py-0.5 font-ui text-caption font-bold uppercase tracking-[0.04em] text-fg-3">{exampleLabel}</span>
          {example}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-h2 text-fg">{title}</h2>
        {body && <p className="max-w-[48ch] font-ui text-body text-fg-2">{body}</p>}
      </div>
      {(action || secondary) && <div className="flex flex-wrap items-center gap-3">{action}{secondary}</div>}
      {widen && <div className="flex flex-wrap gap-2">{widen}</div>}
      {nearest}
    </div>
  );
}
