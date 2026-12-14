// Where to go after signing in or up: ?next=/some/page, only ever a path on
// this site (never another site), so a link can't send people elsewhere.
const KEY = "artomango.next";
// A path on this site: starts with one "/", and has no backslash, space or
// control character (browsers drop tabs and newlines, so "/\t/evil.com"
// would become "//evil.com").
export const safePath = (n: string) => n.startsWith("/") && !n.startsWith("//") && !/[\\\s\u0000-\u001f\u007f]/.test(n);

export function nextPath(fallback = "/dashboard"): string {
  if (typeof window === "undefined") return fallback;
  const n = new URLSearchParams(window.location.search).get("next") || "";
  if (safePath(n)) return n;
  return fallback;
}

/** Keep ?next across the confirm-your-email round trip (the email link can't carry it). */
export function rememberNext() {
  const n = nextPath("");
  try { if (n) localStorage.setItem(KEY, n); else localStorage.removeItem(KEY); } catch {}
}
export function takeRememberedNext(fallback = "/dashboard"): string {
  try {
    const n = localStorage.getItem(KEY) || "";
    localStorage.removeItem(KEY);
    if (safePath(n)) return n;
  } catch {}
  return fallback;
}
