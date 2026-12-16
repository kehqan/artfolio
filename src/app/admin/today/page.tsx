"use client";
// Admin › Today (Main frame X-ADMIN-TODAY): what needs you first, then a
// few numbers for the week. Only things the admin can really read.
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { formatAgo, formatDate } from "@/lib/format";
import AdminFrame from "../AdminFrame";

type Need = { what: string; who: string; since: string; href: string };
const WHY: Record<string, string> = { copyright: "not their work", illegal: "breaks the law", personal: "private details", harassment: "harassment", other: "something else" };
const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString();

export default function TodayPage() {
  const [stats, setStats] = useState<{ label: string; n: number | null; href: string }[] | null>(null);
  const [week, setWeek] = useState<{ label: string; n: number | null }[]>([]);
  const [needs, setNeeds] = useState<Need[]>([]);

  useEffect(() => {
    const sb = createClient();
    const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? null : r.count ?? 0; };
    (async () => {
      const since = weekAgo();
      const soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
      const today = new Date().toISOString().slice(0, 10);
      const [reports, artists, venues, calls, works, labels, rep, ends, newVenues, sugg] = await Promise.all([
        count(sb.from("content_reports").select("id", { count: "exact", head: true }).eq("status", "new")),
        count(sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "artist").gte("created_at", since)),
        count(sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "venue").gte("created_at", since)),
        count(sb.from("open_calls").select("id", { count: "exact", head: true }).gte("deadline", today).lte("deadline", soon)),
        count(sb.from("artworks").select("id", { count: "exact", head: true }).gte("created_at", since)),
        count(sb.from("wall_labels").select("id", { count: "exact", head: true }).gte("created_at", since)),
        sb.from("content_reports").select("id,url,reason,created_at").eq("status", "new").order("created_at").limit(8),
        sb.from("open_calls").select("id,title,organizer,deadline").gte("deadline", today).lte("deadline", soon).order("deadline").limit(5),
        sb.from("profiles").select("id,full_name,username,location,created_at").in("role", ["venue", "gallery", "curator"]).gte("created_at", since).order("created_at").limit(8),
        sb.from("wish_places").select("id,name,district,created_at,published,found_by,reviewed").not("found_by", "is", null).eq("published", false).order("created_at").limit(8),
      ]);
      setStats([
        { label: "Reports waiting", n: reports, href: "/admin/reports" },
        { label: "New artists this week", n: artists, href: "/admin/people" },
        { label: "New venues this week", n: venues, href: "/admin/people" },
        { label: "Open calls ending this week", n: calls, href: "/admin/calls" },
      ]);
      setWeek([{ label: "Works added", n: works }, { label: "Wall labels made", n: labels }, { label: "New artists", n: artists }, { label: "New venues", n: venues }]);
      const list: Need[] = [];
      ((rep.data || []) as { id: number; url: string; reason: string; created_at: string }[]).forEach(r =>
        list.push({ what: `Report #${r.id}: ${WHY[r.reason] || r.reason}`, who: r.url.replace(/^https?:\/\/[^/]+/, ""), since: formatAgo(r.created_at, "en"), href: "/admin/reports" }));
      ((ends.data || []) as { title: string; organizer: string | null; deadline: string }[]).forEach(c =>
        list.push({ what: `Open call ends ${formatDate(c.deadline, "en")}`, who: [c.title, c.organizer].filter(Boolean).join(" · "), since: "", href: "/admin/calls" }));
      ((newVenues.data || []) as { id: string; full_name: string | null; username: string | null; location: string | null; created_at: string }[]).forEach(v =>
        list.push({ what: "Joined: say hello", who: [v.full_name || v.username, v.location].filter(Boolean).join(" · "), since: formatAgo(v.created_at, "en"), href: `/admin/people/${v.id}` }));
      ((sugg.data || []) as { id: string; name: string; district: string | null; created_at: string; reviewed?: boolean | null }[]).filter(p => !p.reviewed).forEach(p =>
        list.push({ what: "Place suggested by an artist", who: [p.name, p.district].filter(Boolean).join(" · "), since: formatAgo(p.created_at, "en"), href: `/admin/places/${p.id}` }));
      setNeeds(list);
    })();
  }, []);

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <h1 className="font-display text-h1 leading-tight">Today</h1>
        <p className="pt-1 text-body text-fg-2">{formatDate(new Date(), "en")} · what needs you first</p>

        <div className="grid grid-cols-2 gap-4 pt-6 lg:grid-cols-4">
          {(stats || Array.from({ length: 4 }, () => null)).map((s, i) => (
            s ? (
              <Link key={s.label} href={s.href} className="am-press rounded-card border-outline border-line bg-surface p-4 hover:border-ink">
                <span className="block font-display text-[44px] font-extrabold leading-none tabular-nums">{s.n ?? "–"}</span>
                <span className="block pt-2 text-body-sm text-fg-2">{s.label}</span>
              </Link>
            ) : <div key={i} className="h-[104px] animate-pulse rounded-card bg-sunken" />
          ))}
        </div>

        <div className="grid gap-5 pt-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-card border-outline border-line bg-surface">
            <table className="w-full text-left">
              <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
                <th className="px-4 py-3">Needs you</th><th className="px-4 py-3">Who</th><th className="px-4 py-3">Since</th>
              </tr></thead>
              <tbody>
                {needs.map((n, i) => (
                  <tr key={i} className="border-b-hair border-line text-body-sm hover:bg-sunken">
                    <td className="px-4 py-3 font-semibold"><Link href={n.href} className="hover:underline">{n.what}</Link></td>
                    <td className="max-w-[280px] truncate px-4 py-3">{n.who}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-fg-3">{n.since}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {stats && needs.length === 0 && <p className="px-4 py-10 text-center text-body text-fg-2">Nothing needs you right now. Add an open call, or check the home page photos.</p>}
          </div>
          <section className="rounded-card border-outline border-line bg-surface p-5">
            <h2 className="font-display text-h2">This week</h2>
            <ul className="pt-2">
              {week.map(w => (
                <li key={w.label} className="flex items-center justify-between border-b-hair border-line py-2.5 text-body last:border-b-0">
                  <span>{w.label}</span><span className="font-bold tabular-nums">{w.n ?? "–"}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </AdminFrame>
  );
}
