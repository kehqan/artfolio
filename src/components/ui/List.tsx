// One list split by headings (docs/ux handoff, section 4): the shape of
// every tab. Rows drill down one level; nothing inside a tab is another menu.
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "./cn";

export function ListSection({ title, action, children, className }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-2", className)}>
      {(title || action) && (
        <div className="flex items-baseline justify-between gap-3 px-1">
          {title && <h2 className="font-ui text-label font-bold uppercase tracking-[0.04em] text-fg-3">{title}</h2>}
          {action}
        </div>
      )}
      <ul className="am-stagger overflow-hidden rounded-card border-hair border-line bg-surface">{children}</ul>
    </section>
  );
}

export interface RowProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Icon tile or thumbnail on the left. */
  lead?: ReactNode;
  /** Price, badge or count on the right. */
  trail?: ReactNode;
  href?: string;
  /** Opens outside the app (public page, guides on another site). */
  external?: boolean;
  onClick?: () => void;
  /** Hide the chevron (rows that do something in place). */
  chevron?: boolean;
  className?: string;
}

const rowCls = "am-press flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fast hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-none";

export function Row({ title, sub, lead, trail, href, external, onClick, chevron, className }: RowProps) {
  const showChevron = chevron ?? !!(href || onClick);
  const inner = (
    <>
      {lead && <span className="shrink-0">{lead}</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="line-clamp-2 font-ui text-body font-semibold text-fg">{title}</span>
        {sub && <span className="font-ui text-body-sm text-fg-3">{sub}</span>}
      </span>
      {trail && <span className="shrink-0 font-ui text-label font-semibold text-fg-2">{trail}</span>}
      {showChevron && <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />}
    </>
  );
  return (
    <li className={cn("border-b-hair border-line last:border-b-0", className)}>
      {href ? (
        external
          ? <a href={href} target="_blank" rel="noreferrer" className={rowCls}>{inner}</a>
          : <Link href={href} className={rowCls}>{inner}</Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={rowCls}>{inner}</button>
      ) : (
        <div className={cn(rowCls, "active:transform-none hover:bg-transparent")}>{inner}</div>
      )}
    </li>
  );
}

/** Small square icon tile for the lead slot. */
export function RowIcon({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "mango" }) {
  return (
    <span className={cn(
      "grid h-10 w-10 place-items-center rounded-control border-hair",
      tone === "mango" ? "border-ink bg-mango text-on-mango" : "border-line bg-sunken text-fg-2",
    )}>
      {children}
    </span>
  );
}
