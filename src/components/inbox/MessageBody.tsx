"use client";
// A message's text, with Artomango links turned into things you can tap.
//
// Offers and requests put links in the message (they also go out by email,
// where links are all there is). In the chat a raw link is a long, ugly line
// that pushed bubbles off the screen. Here:
//   - a work's link        → a small card: photo, title, medium · price
//   - a deal or agreement  → a button ("See the offer", "Answer here")
//   - any other link       → short and tappable (artomango.com/…, etsy.com/…)
// Both people see the same card, and it opens the work for both.
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronRight, ExternalLink, Handshake, ImageIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { keep, peek } from "@/lib/kept";
import { formatPrice } from "@/lib/artwork-stage";
import { cn } from "@/components/ui";

const URL_RE = /https?:\/\/[^\s<>"')]+/g;
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const WORK_RE = new RegExp(`^/artwork/(${UUID})(?:/passport)?/?$`, "i");
const DEAL_RE = new RegExp(`^/dashboard/(?:inbox/deals|contracts)(?:/${UUID}|\\?deal=${UUID}|/?$)`, "i");
const OUR_HOSTS = /(^|\.)artomango\.com$|^localhost(:\d+)?$|\.vercel\.app$/i;

type Work = { id: string; title: string | null; images: string[] | null; medium: string | null; price: number | null; currency: string | null; user_id: string | null };

type Piece =
  | { kind: "text"; text: string }
  | { kind: "work"; id: string; label: string | null }
  | { kind: "action"; href: string; label: string | null };

function parseUrl(raw: string): { path: string; ours: boolean } | null {
  try {
    const u = new URL(raw);
    const ours = OUR_HOSTS.test(u.host) || (typeof window !== "undefined" && u.host === window.location.host);
    return { path: u.pathname + u.search, ours };
  } catch { return null; }
}

/** Split a message into text, work cards, buttons and short links. */
export function parseMessage(body: string): Piece[] {
  const out: Piece[] = [];
  const lines = body.split("\n");
  let buffer: string[] = [];
  const flush = () => { if (buffer.length) { out.push({ kind: "text", text: buffer.join("\n") }); buffer = []; } };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const only = line.trim().match(/^(https?:\/\/\S+)$/);
    const parsed = only ? parseUrl(only[1]) : null;
    if (parsed?.ours) {
      const work = parsed.path.match(WORK_RE);
      if (work) {
        // "· Blue hour (Oil · 12 000 Kč)" right above the link: the card says it.
        const prev = buffer[buffer.length - 1];
        const label = prev && /^\s*[·•\-]\s*/.test(prev) ? prev.replace(/^\s*[·•\-]\s*/, "").trim() : null;
        if (label) buffer.pop();
        flush();
        out.push({ kind: "work", id: work[1].toLowerCase(), label });
        continue;
      }
      if (DEAL_RE.test(parsed.path)) {
        // "See the offer:" / "Answer here:" right above the link becomes the button.
        const prev = buffer[buffer.length - 1];
        const label = prev && /:\s*$/.test(prev) && prev.trim().length <= 40 ? prev.trim().replace(/:\s*$/, "") : null;
        if (label) buffer.pop();
        flush();
        out.push({ kind: "action", href: parsed.path, label });
        continue;
      }
    }
    // "Answer here: https://…/deals/…" on one line.
    const labelled = line.trim().match(/^(.{1,40}?):\s*(https?:\/\/\S+)$/);
    const lp = labelled ? parseUrl(labelled[2]) : null;
    if (labelled && lp?.ours && DEAL_RE.test(lp.path)) {
      flush();
      out.push({ kind: "action", href: lp.path, label: labelled[1].trim() });
      continue;
    }
    buffer.push(line);
  }
  flush();
  // Tidy blank lines left around cards.
  return out
    .map(p => (p.kind === "text" ? { ...p, text: p.text.replace(/^\n+|\n+$/g, "") } : p))
    .filter(p => p.kind !== "text" || p.text.trim() !== "");
}

function shortLink(href: string, external: boolean) {
  if (!external) return `artomango.com${href.length > 28 ? href.slice(0, 26) + "…" : href}`;
  try {
    const u = new URL(href);
    const path = u.pathname === "/" ? "" : u.pathname;
    return u.host.replace(/^www\./, "") + (path.length > 18 ? path.slice(0, 16) + "…" : path);
  } catch { return href.slice(0, 32) + "…"; }
}

/** Load the works a message points at (kept for the visit, one trip per chat). */
function useWorks(ids: string[]) {
  const key = ids.join(",");
  const [map, setMap] = useState<Record<string, Work | null>>(() => {
    const m: Record<string, Work | null> = {};
    ids.forEach(id => { const w = peek<Work | null>(`work:${id}`); if (w !== undefined) m[id] = w; });
    return m;
  });
  useEffect(() => {
    const need = ids.filter(id => peek(`work:${id}`) === undefined);
    if (!need.length) return;
    let gone = false;
    createClient().from("artworks").select("id,title,images,medium,price,currency,user_id").in("id", need)
      .then(({ data }) => {
        const found = new Map(((data || []) as Work[]).map(w => [w.id, w]));
        const next: Record<string, Work | null> = {};
        need.forEach(id => { const w = found.get(id) ?? null; keep(`work:${id}`, w); next[id] = w; });
        if (!gone) setMap(m => ({ ...m, ...next }));
      });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return map;
}

export function MessageBody({ body, mine, me }: { body: string; mine: boolean; me: string }) {
  const pieces = useMemo(() => parseMessage(body), [body]);
  const ids = useMemo(() => Array.from(new Set(pieces.flatMap(p => (p.kind === "work" ? [p.id] : [])))), [pieces]);
  const works = useWorks(ids);
  const chip = mine ? "border-ink bg-surface text-fg" : "border-line-strong bg-page text-fg";

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {pieces.map((p, i) => {
        if (p.kind === "text") return <span key={i} className="whitespace-pre-wrap [overflow-wrap:anywhere]"><Linked text={p.text} /></span>;
        if (p.kind === "work") {
          const w = works[p.id];
          const href = w && w.user_id === me ? `/dashboard/artworks/${p.id}` : `/artwork/${p.id}/passport`;
          const title = w?.title || p.label?.replace(/\s*\(.*\)\s*$/, "") || "A work";
          const sub = w ? [w.medium, formatPrice(w.price, w.currency)].filter(Boolean).join(" · ") : p.label?.match(/\((.*)\)/)?.[1] || "";
          const img = w?.images?.[0];
          return (
            <Link key={i} href={href} className={cn("am-press flex min-w-0 items-center gap-3 rounded-control border-hair p-2 pr-3 no-underline", chip)}>
              <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-chip bg-sunken text-fg-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img ? <img src={img} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : <ImageIcon size={18} aria-hidden />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-ui text-label font-bold">{title}</span>
                {sub && <span className="truncate font-ui text-caption text-fg-3">{sub}</span>}
              </span>
              <ChevronRight size={16} aria-hidden className="shrink-0 text-fg-3" />
            </Link>
          );
        }
        if (p.kind === "action") {
          return (
            <Link key={i} href={p.href} className={cn("am-press inline-flex h-10 w-fit max-w-full items-center gap-2 rounded-pill border-outline px-4 font-ui text-label font-bold no-underline", mine ? "border-ink bg-ink text-on-inverse" : "border-ink bg-mango text-on-mango")}>
              <Handshake size={16} aria-hidden className="shrink-0" /> <span className="truncate">{p.label || "Open the offer"}</span>
            </Link>
          );
        }
        return null;
      })}
    </div>
  );
}

/** Plain text with any links inside it shortened and tappable. */
function Linked({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  const re = new RegExp(URL_RE.source, "g");
  while ((m = re.exec(text))) {
    parts.push(text.slice(last, m.index));
    const p = parseUrl(m[0]);
    parts.push(p?.ours
      ? <Link key={m.index} href={p.path} className="font-semibold underline underline-offset-2">{shortLink(p.path, false)}</Link>
      : <a key={m.index} href={m[0]} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-0.5 font-semibold underline underline-offset-2">{shortLink(m[0], true)}<ExternalLink size={12} aria-hidden /></a>);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}
