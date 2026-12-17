"use client";
// Bottom sheet (docs/ux handoff, section 4). Quick jobs open here so you
// never leave the page you are on. Rises from the bottom on phones (sheet
// spring), becomes a centred dialog on desktop. Drag the handle down, tap
// the dimmed page or press Escape to close.
//
// Sheets are addressable: useSheet("offer") reads and writes ?sheet=offer,
// so Back closes the sheet and a link can open it.
import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { cn } from "./cn";
import { useKept, useRefresh } from "@/lib/kept";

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

const DRAG_CLOSE_PX = 96;      // or a quarter of the sheet, whichever is less
const FLICK_PX_PER_MS = 0.5;   // a quick flick closes even if short

export function Sheet({ open, onClose, title, description, footer, children, height = "auto", className, enter = "slide", leave = "slide" }: SheetProps) {
  const titleId = useId();
  const { t } = useT();
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  const dragRef = useRef(0);
  const samples = useRef<{ y: number; t: number }[]>([]);
  const [settling, setSettling] = useState(false);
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

  // Runs when the sheet opens and closes, never on a re-render: callers pass
  // a new onClose arrow on every render, and re-running this used to hand
  // focus back to the page while someone was typing in a field, which shut
  // the phone keyboard the moment it opened ("fields you can't tap").
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    // Focus the panel (for Escape and screen readers), never a field: the
    // keyboard opens only when the person taps a field.
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (window.matchMedia?.("(pointer: fine)").matches) prev?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // A field tapped inside the sheet stays in view above the keyboard.
  useEffect(() => {
    const el = panel.current;
    if (!mounted || !el) return;
    const onFocus = (e: FocusEvent) => {
      const f = e.target as HTMLElement;
      if (!f.matches?.("input, textarea, select, [contenteditable]")) return;
      // Wait for the keyboard to finish rising, then bring the field into view.
      setTimeout(() => f.scrollIntoView({ block: "center", behavior: "smooth" }), 320);
    };
    el.addEventListener("focusin", onFocus);
    return () => el.removeEventListener("focusin", onFocus);
  }, [mounted]);

  // Touch: native listeners, because only a non-passive touchmove can stop
  // the content scrolling while the sheet is being pulled.
  const handlers = useRef<{ begin: (y: number) => void; follow: (y: number) => boolean; end: () => void } | null>(null);
  useEffect(() => {
    const el = panel.current;
    if (!mounted || !el) return;
    let x0 = 0, y0 = 0, decided = false, active = false, inside = false;
    const ts = (e: TouchEvent) => {
      if (window.innerWidth >= 1024 || e.touches.length > 1) return;
      const tgt = e.target as Element;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; decided = false; active = false;
      inside = !!scroller.current?.contains(tgt);
      if (tgt.closest("input, textarea, select, [contenteditable]")) decided = true; // typing, not folding
    };
    const tm = (e: TouchEvent) => {
      const x = e.touches[0].clientX, y = e.touches[0].clientY;
      if (!decided) {
        const dx = x - x0, dy = y - y0;
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        decided = true;
        if (Math.abs(dx) > Math.abs(dy)) return; // a photo strip or a swipe row
        const atTop = !inside || (scroller.current?.scrollTop ?? 0) <= 0;
        if (dy > 0 && atTop) { active = true; handlers.current?.begin(y0); }
      }
      if (active) { e.preventDefault(); handlers.current?.follow(y); }
    };
    const te = () => { if (active) handlers.current?.end(); active = false; };
    el.addEventListener("touchstart", ts, { passive: true });
    el.addEventListener("touchmove", tm, { passive: false });
    el.addEventListener("touchend", te);
    el.addEventListener("touchcancel", te);
    return () => {
      el.removeEventListener("touchstart", ts);
      el.removeEventListener("touchmove", tm);
      el.removeEventListener("touchend", te);
      el.removeEventListener("touchcancel", te);
    };
  }, [mounted]);

  if (!mounted) return null;

  // Pull down to fold the sheet away. The sheet follows the finger and the
  // page behind brightens as it goes; let go past a quarter (or flick) and
  // it slides on down, otherwise it springs back. Works from the handle and
  // title, and from the content once it is scrolled to the top.
  const begin = (y: number) => { start.current = y; samples.current = [{ y, t: performance.now() }]; setSettling(false); };
  const follow = (y: number) => {
    if (start.current == null) return false;
    const dy = y - start.current;
    // Upwards: a little rubber band, never more than 12 px.
    const d = dy >= 0 ? dy : -Math.min(12, Math.sqrt(-dy) * 2);
    dragRef.current = d; setDrag(d);
    samples.current.push({ y, t: performance.now() });
    if (samples.current.length > 5) samples.current.shift();
    return true;
  };
  const end = () => {
    if (start.current == null) return;
    start.current = null;
    const h = panel.current?.offsetHeight || 400;
    const a = samples.current[0], b = samples.current[samples.current.length - 1];
    const v = a && b && b.t > a.t ? (b.y - a.y) / (b.t - a.t) : 0;
    const d = dragRef.current;
    if (d > Math.min(DRAG_CLOSE_PX, h / 4) || (v > FLICK_PX_PER_MS && d > 24)) onCloseRef.current();
    else { setSettling(true); dragRef.current = 0; setDrag(0); }
  };
  handlers.current = { begin, follow, end };
  const onPointerDown = (e: React.PointerEvent) => { if (e.pointerType === "touch") return; begin(e.clientY); (e.target as Element).setPointerCapture?.(e.pointerId); };
  const onPointerMove = (e: React.PointerEvent) => { if (e.pointerType !== "touch") follow(e.clientY); };
  const onPointerUp = (e: React.PointerEvent) => { if (e.pointerType !== "touch") end(); };

  const h = panel.current?.offsetHeight || 600;
  const fade = drag > 0 ? Math.max(0, 1 - drag / h) : 1;

  // Portalled to <body>: the page wrapper animates (transform), which would
  // trap the sheet under the tab bar.
  if (typeof document === "undefined") return null;
  return createPortal(
    // Bottom edge sits on top of the phone keyboard (--kb, set by
    // KeyboardInset), so the footer's main button is never hidden behind it.
    <div className={cn("fixed inset-x-0 top-0 bottom-[var(--kb,0px)] z-modal flex items-end justify-center lg:items-center lg:p-6", leaving && "am-sheet-leave pointer-events-none", enter === "morph" && "am-sheet-morph")}>
      <div aria-hidden className="am-sheet-scrim absolute inset-0 bg-scrim" onClick={onClose}
        style={drag > 0 ? (leaving ? { opacity: 0, animation: "none", transition: "opacity 200ms ease-in" } : { opacity: fade, animation: "none" })
          : settling ? { transition: "opacity 260ms ease-out" } : undefined} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={drag ? ({ transform: `translateY(${drag}px)`, transition: "none", animation: leaving ? undefined : "none", ["--drag" as string]: `${Math.max(0, drag)}px` } as React.CSSProperties)
          : settling ? { transition: "transform 320ms cubic-bezier(.2,.9,.25,1.15)" } : undefined}
        className={cn(
          "am-sheet-panel relative flex w-full flex-col rounded-t-[22px] border-outline border-b-0 border-ink bg-surface shadow-hard-3 outline-none",
          "pb-[env(safe-area-inset-bottom)] transition-transform duration-base ease-out lg:rounded-card lg:border-b-outline lg:pb-0",
          !/max-w-/.test(className || "") && "max-w-[560px]",
          height === "full" ? "h-[calc((100dvh-var(--kb,0px))*0.92)] lg:h-[min(820px,90dvh)]" : "max-h-[calc((100dvh-var(--kb,0px))*0.9)]",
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
          <div className="flex items-start gap-3 px-5 pb-3 pt-1 lg:px-6 lg:pt-6"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {title && <h2 id={titleId} className="font-display text-h2 text-fg">{title}</h2>}
              {description && <p className="font-ui text-body-sm text-fg-2">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label={t("common.close")}
              className="am-press -mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-pill text-fg-3 hover:bg-sunken hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink">
              <X size={18} aria-hidden />
            </button>
          </div>
        )}
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 lg:px-6 lg:pb-6">{children}</div>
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
