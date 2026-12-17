// "Open for you" in one place: Home and the Places tab count the same thing.
// Walls venues posted that still want art (not yours, live, not over), plus
// places to ask that opened for you because you asked or kept them.
import { type FeedItem, isLive, isPast, wantsArt } from "@/app/dashboard/scene/feed";
import type { WishPlace } from "@/lib/wish";

export const openWalls = (feed: FeedItem[], me: string | null | undefined) =>
  feed.filter(i => i.userId !== me && isLive(i) && !isPast(i) && wantsArt(i) && i.source === "pool");

export const openedPlaces = (list: WishPlace[] | null | undefined) =>
  (list || []).filter(p => p.status === "open" && (p.asked || p.kept));
