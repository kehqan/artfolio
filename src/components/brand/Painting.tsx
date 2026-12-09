// Artomango's own bird-and-flower paintings (public/art). Quiet company for
// screens with no artist's work on them: sign-in, 404. Paper is removed in the
// files, so they sit straight on the page colour. Never next to real art.
import { cn } from "@/components/ui";

const ART = {
  sparrow: { w: 645, h: 533, origin: "100% 30%" },
  blossom: { w: 820, h: 452, origin: "100% 0%" },
  heron: { w: 541, h: 629, origin: "50% 100%" },
  mango: { w: 502, h: 497, origin: "75% 0%" },
} as const;

export type PaintingName = keyof typeof ART;

/** sway: a slow breeze around the point the branch grows from. */
export function Painting({ name, className, sway = true, eager }: { name: PaintingName; className?: string; sway?: boolean; eager?: boolean }) {
  const a = ART[name];
  return (
    <img
      src={`/art/${name}.webp`}
      alt=""
      aria-hidden
      width={a.w}
      height={a.h}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      style={{ transformOrigin: a.origin }}
      className={cn("pointer-events-none select-none am-ink-in", sway && "am-sway", className)}
    />
  );
}
