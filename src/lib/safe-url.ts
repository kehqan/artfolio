// Links people type (a website, a submission link, a Buy link) end up as
// <a href>. A link that starts with "javascript:" would run code for whoever
// clicks it. Only web and email links get through; "mysite.com" becomes
// "https://mysite.com".
export function safeHref(raw: string | null | undefined): string | undefined {
  const s = (raw || "").trim();
  if (!s) return undefined;
  if (/^(https?:\/\/|mailto:)/i.test(s)) return s;
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^:/]+:\d/.test(s)) return undefined; // javascript:, data:, vbscript:
  return `https://${s.replace(/^\/+/, "")}`;
}

/**
 * An image someone else chose, shown only when it is one of ours (our
 * storage, or a path on this site). A picture from any other site would tell
 * that site who opened the page, like a tracking pixel.
 */
export function ownImage(raw: string | null | undefined): string | undefined {
  const s = (raw || "").trim();
  if (!s) return undefined;
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    const u = new URL(s);
    const storage = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host : "";
    if (u.protocol === "https:" && (u.host === storage || u.hostname === "artomango.com" || u.hostname.endsWith(".artomango.com"))) return s;
  } catch { /* not a link */ }
  return undefined;
}
