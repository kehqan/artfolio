"use client";
// Desktop layouts (round 2 testers, Dec 2026: "the desktop is a stretched
// phone"). useWide() is true on a laptop-wide window (the side rail shows,
// Tailwind lg); useFinePointer() is true with a mouse or trackpad, so copy
// can say "click" instead of "tap". Both are false on the server and on the
// first paint, then follow the window.
import { useSyncExternalStore } from "react";

function useQuery(q: string): boolean {
  return useSyncExternalStore(
    cb => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const m = window.matchMedia(q);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => (typeof window !== "undefined" && !!window.matchMedia?.(q).matches),
    () => false,
  );
}

export const WIDE = "(min-width: 1024px)";
export function useWide() { return useQuery(WIDE); }
export function useFinePointer() { return useQuery("(pointer: fine)"); }
