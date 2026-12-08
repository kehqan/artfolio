"use client";
// A list row you can swipe left to put away (Inbox: archive, with Undo).
// The row follows the finger; past the line it slides out and folds shut.
// Short swipes spring back. Vertical scrolling is never blocked.
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui";

const LINE = 96; // px past which letting go does the action

export function SwipeRow({ children, label, icon, onSwipe, className }: {
  children: ReactNode;
  label: string;
  icon: ReactNode;
  onSwipe: () => void;
  className?: string;
}) {
  const [dx, setDx] = useState(0);
  const [phase, setPhase] = useState<"idle" | "drag" | "out" | "gone">("idle");
  const start = useRef<{ x: number; y: number; id: number; axis: "x" | "y" | null } | null>(null);
  const moved = useRef(false);

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null };
    moved.current = false;
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const x = e.clientX - s.x, y = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
      s.axis = Math.abs(x) > Math.abs(y) ? "x" : "y";
      if (s.axis === "x") { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setPhase("drag"); }
    }
    if (s.axis !== "x") return;
    moved.current = true;
    // Left only; a little give to the right.
    setDx(x < 0 ? x : Math.min(x * 0.2, 16));
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.axis !== "x") return;
    if (dx < -LINE) {
      setPhase("out");
      if (navigator.vibrate) navigator.vibrate(8);
      setTimeout(() => setPhase("gone"), 180);
      setTimeout(onSwipe, 380);
    } else { setPhase("idle"); setDx(0); }
  };

  const past = dx < -LINE;
  return (
    <li className={cn("grid transition-[grid-template-rows,opacity] duration-200 ease-out", phase === "gone" ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]", className)}>
      <div className="relative min-h-0 overflow-hidden rounded-control">
        {/* What's under the row */}
        <div aria-hidden className={cn("absolute inset-0 flex items-center justify-end gap-2 rounded-control pr-5 font-ui text-label font-semibold transition-colors duration-fast",
          past || phase === "out" ? "bg-ink text-on-inverse" : "bg-sunken text-fg-2", dx === 0 && phase === "idle" && "opacity-0")}>
          <span className={cn("transition-transform duration-fast", past && "scale-110")}>{icon}</span>{label}
        </div>
        <div
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onClickCapture={e => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}
          style={{ transform: phase === "out" || phase === "gone" ? "translateX(-105%)" : dx ? `translateX(${dx}px)` : undefined, touchAction: "pan-y" }}
          className={cn("relative bg-page md:bg-surface", phase !== "drag" && "transition-transform duration-200 ease-out")}>
          {children}
        </div>
      </div>
    </li>
  );
}
