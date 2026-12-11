"use client";
// Home: two reasons to come back. "Out in the world" (how often people look
// at your work on walls, and tap Buy) and the next open-call deadlines.
import { useKept, useRefresh } from "@/lib/kept";
import { createClient } from "@/lib/supabase/client";
import { loadStats } from "@/lib/labels";
import { loadTaps } from "@/lib/buy";
import { type OpenCall, loadCalls, loadSaved } from "@/lib/open-calls";

export type Reach = {
  labels: number;
  /** Scans in the last 30 days, and the place with the most. */
  scans30: number; top: { place: string; title: string; n: number } | null;
  taps30: number; links: number;
  /** The last 7 days, for Home's "This week" row. */
  scans7: number; taps7: number; top7: string | null;
  /** Scans per day for the last 7 days, oldest first (today last). */
  days7: number[];
};

export function useReach(me: string | null) {
  const [r, setR] = useKept<Reach | null>("home:reach", null);
  useRefresh("home:reach", async () => {
    if (!me) return;
    const sb = createClient();
    await (async () => {
      const [{ data: ls }, taps, { count: links }] = await Promise.all([
        sb.from("wall_labels").select("id, place_name, artwork_id"),
        loadTaps(sb),
        sb.from("artwork_buy_links").select("artwork_id", { count: "exact", head: true }).eq("user_id", me),
      ]);
      const labels = (ls || []) as { id: string; place_name: string | null; artwork_id: string }[];
      const rows = await loadStats(sb, labels.map(l => l.id));
      const since = Date.now() - 30 * 864e5;
      const week = Date.now() - 7 * 864e5;
      const per: Record<string, number> = {};
      const perPlace7: Record<string, number> = {};
      const placeOf = new Map(labels.map(l => [l.id, l.place_name]));
      let scans30 = 0, scans7 = 0;
      const days7 = [0, 0, 0, 0, 0, 0, 0];
      const today0 = new Date(); today0.setHours(0, 0, 0, 0);
      rows.forEach(x => {
        if (x.action !== "scan") return;
        const at = new Date(x.hour).getTime();
        if (at > since) { scans30 += x.n; per[x.label_id] = (per[x.label_id] || 0) + x.n; }
        if (at > week) { scans7 += x.n; const ago = Math.floor((today0.getTime() - at) / 864e5) + 1; const di = 6 - Math.max(0, ago); if (di >= 0 && di < 7) days7[di] += x.n; const p = placeOf.get(x.label_id); if (p) perPlace7[p] = (perPlace7[p] || 0) + x.n; }
      });
      const top7 = Object.entries(perPlace7).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      const best = labels.filter(l => per[l.id] && l.place_name).sort((a, b) => per[b.id] - per[a.id])[0];
      let top: Reach["top"] = null;
      if (best) {
        const { data: w } = await sb.from("artworks").select("title").eq("id", best.artwork_id).maybeSingle();
        top = { place: best.place_name!, title: (w as { title?: string } | null)?.title || "your work", n: per[best.id] };
      }
      setR({ labels: labels.length, scans30, top, taps30: taps.filter(t => new Date(t.hour).getTime() > since).length, links: links || 0,
        scans7, taps7: taps.filter(t => new Date(t.hour).getTime() > week).length, top7, days7 });
    })();
  }, { ready: !!me });
  return r;
}

export function useNextCalls(me: string | null) {
  const [calls, setCalls] = useKept<OpenCall[] | null>("home:calls", null);
  const [saved, setSaved] = useKept<Record<string, string>>("home:calls:saved", {});
  useRefresh("home:calls", async () => {
    if (!me) return;
    const sb = createClient();
    await Promise.all([
      loadCalls(sb, { limit: 4 }).then(c => setCalls((c || []).filter(x => x.published))),
      loadSaved(sb, me).then(setSaved).catch(() => {}),
    ]);
  }, { ready: !!me });
  return { calls, saved };
}
