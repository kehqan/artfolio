// Artomango's own bird-and-flower paintings (public/art). Quiet company for
// screens with no artist's work on them: sign-in, 404. Paper is removed in the
// files, so they sit straight on the page colour. Never next to real art.
import { cn } from "@/components/ui";

const ART = {
  sparrow: { w: 645, h: 533, sw: 420, origin: "100% 30%" },
  blossom: { w: 820, h: 452, sw: 420, origin: "100% 0%" },
  heron: { w: 541, h: 629, sw: 361, origin: "50% 100%" },
  mango: { w: 502, h: 497, sw: 420, origin: "75% 0%" },
} as const;

export type PaintingName = keyof typeof ART;

/** sway: a slow breeze around the point the branch grows from.
 *  eager: above the fold, so the browser fetches it with the HTML (high priority).
 *  sizes: how wide it shows, so phones get the small file. Files never change
 *  (cached for a year), so a new painting needs a new file name. */
export function Painting({ name, className, sway = true, eager, sizes = "(min-width: 1024px) 45vw, 90vw" }: { name: PaintingName; className?: string; sway?: boolean; eager?: boolean; sizes?: string }) {
  const a = ART[name];
  return (
    <img
      src={`/art/${name}.webp`}
      srcSet={`/art/${name}-420.webp ${a.sw}w, /art/${name}.webp ${a.w}w`}
      sizes={sizes}
      alt=""
      aria-hidden
      width={a.w}
      height={a.h}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding={eager ? "sync" : "async"}
      draggable={false}
      style={{ transformOrigin: a.origin }}
      className={cn("pointer-events-none select-none am-ink-in", sway && "am-sway", className)}
    />
  );
}
