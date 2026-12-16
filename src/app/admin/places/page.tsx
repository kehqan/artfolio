"use client";
// Admin › Places (Kasra 2026-12-16): what artists want, before the places
// join. Totals on top, then every place with where it came from (added by
// you, or suggested by an artist), its step, and how many asked, kept and
// offered works. Click a place for its profile and results.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, cn } from "@/components/ui";
import { formatAgo } from "@/lib/format";
import { WallArt } from "@/components/places/WallArt";
import AdminFrame from "../AdminFrame";
import { STEP, suggestedOf, type Counts, type Place } from "./Editor";

type Filter = "all" | "suggested" | "asks" | "talking" | "open" | "hidden";
type Sort = "asked" | "kept" | "recent" | "order";

const hiddenOf = (p: Place) => !p.published && !suggestedOf(p);

export default function AdminPlacesPage() {
  const router = useRouter();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [people, setPeople] = useState<Record<string, string>>({});
  const [artists, setArtists] = useState<{ all: number; asked: number } | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("asked");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const sb = createClient();
    const [{ data, error }, { data: c }, { count: all }, { data: askers }] = await Promise.all([
      sb.from("wish_places").select("*").order("sort").order("created_at"),
      sb.rpc("admin_wish_places"),
      sb.from("profiles").select("id", { count: "exact", head: true }).eq("role", "artist"),
      sb.from("wish_asks").select("artist_id").limit(5000),
    ]);
    if (error) { setErr("Places didn't load. Run database/migrations/20261213_wish_places.sql in Supabase first."); setPlaces([]); return; }
    if (!c) setErr("Run database/migrations/20261217_places_keep.sql in Supabase to see keeps and views.");
    const list = ((data || []) as Place[]).map(p => ({ ...p, photos: p.photos || [], tags: p.tags || [] }));
    setPlaces(list);
    setCounts(Object.fromEntries(((c || []) as Counts[]).map(x => [x.id, x])));
    setArtists({ all: all || 0, asked: new Set(((askers || []) as { artist_id: string }[]).map(a => a.artist_id)).size });
    const ids = Array.from(new Set(list.map(p => p.found_by).filter(Boolean))) as string[];
    if (ids.length) {
      const { data: ps } = await sb.from("profiles").select("id, full_name, username").in("id", ids);
      setPeople(Object.fromEntries(((ps || []) as { id: string; full_name: string | null; username: string | null }[]).map(p => [p.id, p.full_name || p.username || "an artist"])));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const test = useCallback((p: Place, f: Filter) => f === "all" ? true : f === "suggested" ? suggestedOf(p) : f === "hidden" ? hiddenOf(p) : p.published && p.status === f, []);
  const n = (f: Filter) => (places || []).filter(p => test(p, f)).length;
  const shown = useMemo(() => {
    const list = (places || []).filter(p => test(p, filter));
    const c = (p: Place) => counts[p.id];
    return list.sort((a, b) =>
      Number(suggestedOf(b)) - Number(suggestedOf(a)) ||
      (sort === "asked" ? (c(b)?.asks || 0) - (c(a)?.asks || 0)
        : sort === "kept" ? (c(b)?.keeps || 0) - (c(a)?.keeps || 0)
        : sort === "recent" ? (c(b)?.last_ask || "").localeCompare(c(a)?.last_ask || "")
        : a.sort - b.sort));
  }, [places, filter, sort, counts, test]);

  const sum = (k: "asks" | "keeps" | "works") => Object.values(counts).reduce((s, c) => s + (c[k] || 0), 0);
  const total = [
    { label: "Artists who asked", value: artists?.asked ?? "–", sub: artists ? `of ${artists.all} artists` : "" },
    { label: "Asks", value: sum("asks"), sub: "all places" },
    { label: "Kept", value: sum("keeps"), sub: "may ask later" },
    { label: "Works offered", value: sum("works"), sub: "in all asks" },
    { label: "Suggested by artists", value: n("suggested"), sub: n("suggested") ? "waiting for you" : "nothing new" },
  ];

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-h1 leading-tight">Places to ask</h1>
            <p className="pt-1 text-body text-fg-2">What artists want, before the places join.</p>
          </div>
          <Button variant="primary" onClick={() => router.push("/admin/places/new")}><Plus size={16} aria-hidden /> New place</Button>
        </div>
        {err && <div className="pt-4"><Alert tone={places?.length ? "info" : "bad"}>{err}</Alert></div>}

        <div className="grid grid-cols-2 gap-3 pt-5 md:grid-cols-5">
          {total.map(x => (
            <div key={x.label} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">
              <span className="text-label font-bold text-fg-2">{x.label}</span>
              <b className="font-display text-[40px] font-black leading-10 tabular-nums">{x.value}</b>
              <span className="text-label font-semibold text-fg-2">{x.sub}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-5" role="group" aria-label="Show">
          {(["all", "suggested", "asks", "talking", "open", "hidden"] as Filter[]).map(f => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={cn("flex h-9 items-center gap-1.5 rounded-pill border-outline px-4 font-ui text-label font-bold", filter === f ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface")}>
              {{ all: "All", suggested: "Suggested", asks: "Artists ask", talking: "We talk", open: "Wall opens", hidden: "Hidden" }[f]} · {n(f)}
              {f === "suggested" && n(f) > 0 && <span aria-hidden className="h-2 w-2 rounded-full border-hair border-ink bg-mango" />}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-label font-semibold text-fg-2">
            Sort
            <select value={sort} onChange={e => setSort(e.target.value as Sort)} className="h-9 rounded-control border-outline border-line bg-surface px-2 text-label font-bold text-fg">
              <option value="asked">Most asked</option>
              <option value="kept">Most kept</option>
              <option value="recent">Latest ask</option>
              <option value="order">Deck order</option>
            </select>
          </label>
        </div>

        <div className="mt-4 overflow-x-auto rounded-card border-outline border-line bg-surface">
          <table className="w-full min-w-[860px] text-left">
            <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
              <th className="px-4 py-3">Place</th><th className="px-3 py-3">Where it came from</th><th className="px-3 py-3">Step</th>
              <th className="px-3 py-3 text-right">Asked</th><th className="px-3 py-3 text-right">Kept</th><th className="px-3 py-3 text-right">Works</th><th className="px-3 py-3 text-right">Seen</th><th className="px-4 py-3 text-right">Last ask</th>
            </tr></thead>
            <tbody>
              {shown.map(p => {
                const c = counts[p.id];
                const sug = suggestedOf(p);
                return (
                  <tr key={p.id} onClick={() => router.push(`/admin/places/${p.id}`)} className="cursor-pointer border-b-hair border-line text-body-sm hover:bg-sunken">
                    <td className="px-4 py-2.5">
                      <Link href={`/admin/places/${p.id}`} className="flex items-center gap-3" onClick={e => e.stopPropagation()}>
                        <span className="relative block h-11 w-14 shrink-0 overflow-hidden rounded-chip">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.photos[0] ? <img src={p.photos[0]} alt="" className="h-full w-full object-cover" /> : <WallArt seed={p.id} />}
                        </span>
                        <span className="flex min-w-0 flex-col">
                          <b className="truncate font-semibold">{p.name}</b>
                          <span className="truncate text-caption text-fg-3">{p.district || "—"}</span>
                        </span>
                      </Link>
                    </td>
                    <td className={cn("px-3 py-2.5 text-label font-semibold", sug ? "text-fg" : "text-fg-2")}>
                      {p.found_by ? <>{sug && "✦ "}Suggested by {people[p.found_by] || "an artist"}</> : "Added by you"}
                    </td>
                    <td className="px-3 py-2.5">
                      {sug ? <span className="whitespace-nowrap rounded-pill border-hair border-dashed border-ink px-2 py-0.5 text-caption font-bold">New</span>
                        : !p.published ? <span className="whitespace-nowrap rounded-pill bg-sunken px-2 py-0.5 text-caption font-bold text-fg-3">Hidden</span>
                        : <span className={cn("whitespace-nowrap rounded-pill px-2 py-0.5 text-caption font-bold", p.status === "open" ? "bg-mango" : p.status === "talking" ? "bg-ink text-on-inverse" : "bg-sunken")}>{STEP[p.status]}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right font-display text-[18px] font-extrabold tabular-nums">{c?.asks ?? 0}</td>
                    <td className="px-3 py-2.5 text-right font-display text-[18px] font-extrabold tabular-nums">{c?.keeps ?? 0}</td>
                    <td className="px-3 py-2.5 text-right font-display text-[18px] font-extrabold tabular-nums">{c?.works ?? 0}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-fg-2">{c?.seen ?? 0}</td>
                    <td className="px-4 py-2.5 text-right text-label text-fg-2">{c?.last_ask ? formatAgo(c.last_ask, "en") : "—"}</td>
                  </tr>
                );
              })}
              {places && shown.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-body-sm text-fg-3">Nothing here.</td></tr>}
              {places === null && <tr><td colSpan={8} className="px-4 py-8 text-center text-body-sm text-fg-3">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </AdminFrame>
  );
}
