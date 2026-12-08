"use client";
// "Numbers glow mango once": true the first time a count is higher than it
// was on your last visit to Home. Remembered in this browser only.
import { useEffect, useState } from "react";

const KEY = "am_home_seen";

export function useGlow(name: string, value: number | null | undefined) {
  const [glow, setGlow] = useState(false);
  useEffect(() => {
    if (value == null) return;
    let seen: Record<string, number> = {};
    try { seen = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { /* fresh */ }
    const before = seen[name];
    if (typeof before === "number" && value > before) setGlow(true);
    if (before !== value) {
      seen[name] = value;
      try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* private mode */ }
    }
  }, [name, value]);
  return glow;
}
