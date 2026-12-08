"use client";
// Bottom sheet (docs/ux handoff, section 4). Quick jobs open here so you
// never leave the page you are on. Rises from the bottom on phones (sheet
// spring), becomes a centred dialog on desktop. Drag the handle down, tap
// the dimmed page or press Escape to close.
//
// Sheets are addressable: useSheet("offer") reads and writes ?sheet=offer,
// so Back closes the sheet and a link can open it.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "./cn";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Short line under the title. */
  description?: ReactNode;
  /** Pinned under the content (main action last). Rides above the keyboard. */
  footer?: ReactNode;
  children?: ReactNode;
  /** "auto" fits the content; "full" takes nearly the whole screen (agreements, long forms). */
  height?: "auto" | "full";
  className?: string;
  /** "morph": appear in place of the sheet that just closed (no slide up). */
  enter?: "slide" | "morph";
  /** "none": vanish at once, because another sheet takes its place. */
  leave?: "slide" | "none";
}

const DRAG_CLOSE_PX = 96;

export function Sheet({ open, onClose, title, description, footer, children, height = "auto", className, enter = "slide", leave = "slide" }: SheetProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  // Stay on screen for the closing slide, then unmount (motion explains where it went).
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (open) { setMounted(true); setLeaving(false); return; }
    if (!mounted) return;
    if (leave === "none") { setMounted(false); setDrag(0); return; }
    setLeaving(true);
    const t = setTimeout(() => { setMounted(false); setLeaving(false); setDrag(0); }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!mounted) return null;

  const onPointerDown = (e: React.PointerEvent) => { start.current = e.clientY; (e.target as Element).setPointerCapture?.(e.pointerId); };
  const onPointerMove = (e: React.PointerEvent) => { if (start.current != null) setDrag(Math.max(0, e.clientY - start.current)); };
  const onPointerUp = () => {
    if (start.current == null) return;
    start.current = null;
    if (drag > DRAG_CLOSE_PX) onClose(); else setDrag(0);
  };

  // Portalled to <body>: the page wrapper animates (transform), which would
  // trap the sheet under the tab bar.
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={cn("fixed inset-0 z-modal flex items-end justify-center lg:items-center lg:p-6", leaving && "am-sheet-leave pointer-events-none", enter === "morph" && "am-sheet-morph")}>
      <div aria-hidden className="am-sheet-scrim absolute inset-0 bg-scrim" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={drag ? ({ transform: `translateY(${drag}px)`, transition: "none", ["--drag" as string]: `${drag}px` } as React.CSSProperties) : undefined}
        className={cn(
          "am-sheet-panel relative flex w-full flex-col rounded-t-[22px] border-outline border-b-0 border-ink bg-surface shadow-hard-3 outline-none",
          "pb-[env(safe-area-inset-bottom)] transition-transform duration-base ease-out lg:rounded-card lg:border-b-outline lg:pb-0",
          !/max-w-/.test(className || "") && "max-w-[560px]",
          height === "full" ? "h-[92dvh] lg:h-[min(820px,90dvh)]" : "max-h-[88dvh]",
          className,
        )}
      >
        {/* Handle: drag down to close (phones) */}
        <div
          className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        >
          <span aria-hidden className="h-1 w-10 rounded-pill bg-n-300" />
        </div>
        {(title || description) && (
          <div className="flex items-start gap-3 px-5 pb-3 pt-1 lg:px-6 lg:pt-6">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {title && <h2 id={titleId} className="font-display text-h2 text-fg">{title}</h2>}
              {description && <p className="font-ui text-body-sm text-fg-2">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close"
              className="am-press -mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-pill text-fg-3 hover:bg-sunken hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
              <X size={18} aria-hidden />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 lg:px-6 lg:pb-6">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t-hair border-line px-5 py-3 lg:px-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Ties a sheet to the address: ?sheet=<name>. Opening pushes a history entry
 * (so the phone's Back closes it); closing goes back to the page without it.
 */
export function useSheet(name: string) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const open = params.get("sheet") === name;

  const withSheet = useCallback((value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set("sheet", value); else next.delete("sheet");
    const q = next.toString();
    return q ? `${pathname}?${q}` : pathname;
  }, [params, pathname]);

  const show = useCallback(() => router.push(withSheet(name), { scroll: false }), [router, withSheet, name]);
  const hide = useCallback(() => router.replace(withSheet(null), { scroll: false }), [router, withSheet]);

  return { open, show, hide };
}
