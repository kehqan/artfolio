"use client";
// Admin › Works: everything artists upload, newest first, as pictures,
// because art is judged by looking. Hide a work (reports, take-downs)
// without deleting it; the artist still sees it with your note.
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, cn } from "@/components/ui";
import { type AdminWork, SQL_FILE, isHidden, isOnlyMe, isSold, loadWorks } from "@/lib/admin";
import AdminFrame from "../AdminFrame";
import { WorkSheet, WorkTile } from "./WorkParts";
import { fold } from "@/lib/fold";

type Filter = "all" | "sale" | "sold" | "only_me" | "hidden" | "no_photo";
const LABEL: Record<Filter, string> = { all: "All", sale: "For sale", sold: "Sold", only_me: "Only me", hidden: "Hidden by you", no_photo: "No photo" };

export default function AdminWorksPage() {
  const [works, setWorks] = useState<AdminWork[] | null>(null);
  const [canHide, setCanHide] = useState(true);
  const [names, setNames] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      const r = await loadWorks(sb, { limit: 1000 });
      setWorks(r.works); setCanHide(r.canHide);
      const ids = Array.from(new Set(r.works.map(w => w.user_id)));
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await sb.from("profiles").select("id, full_name, username").in("id", ids.slice(i, i + 200));
        setNames(n => ({ ...n, ...Object.fromEntries(((data || []) as { id: string; full_name: string | null; username: string | null }[]).map(p => [p.id, p.full_name || p.username || "an artist"])) }));
      }
    })();
  }, []);

  const test = (w: AdminWork, f: Filter) =>
    f === "all" ? true : f === "hidden" ? isHidden(w) : f === "only_me" ? isOnlyMe(w) : f === "sold" ? isSold(w)
      : f === "no_photo" ? !w.images?.length : w.price != null && !isSold(w) && !isOnlyMe(w) && !isHidden(w);
  const n = (f: Filter) => (works || []).filter(w => test(w, f)).length;

  const shown = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return (works || []).filter(w => test(w, filter)).filter(w => {
      if (!words.length) return true;
      const hay = fold([w.title, w.medium, names[w.user_id]].filter(Boolean).join(" "));
      return words.every(x => hay.includes(x));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [works, q, filter, names]);

  const week = (works || []).filter(w => Date.now() - new Date(w.created_at).getTime() < 7 * 864e5).length;
  const sel = (works || []).find(w => w.id === open) || null;

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <h1 className="font-display text-h1 leading-tight">Works</h1>
        <p className="pt-1 text-body text-fg-2">{works ? `${works.length} works · ${week} added this week` : " "}</p>
        {!canHide && <div className="pt-4"><Alert tone="info">To hide works, run <code>{SQL_FILE}</code> in Supabase.</Alert></div>}

        <div className="flex flex-wrap items-center gap-2 pt-5">
          <label className="flex h-10 min-w-[240px] flex-1 items-center gap-2 rounded-pill border-outline border-line bg-surface px-4 focus-within:border-ink md:max-w-[380px]">
            <Search size={16} aria-hidden className="text-fg-3" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Title, medium or artist" aria-label="Search works" className="min-w-0 flex-1 bg-transparent text-body outline-none" />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
            {(Object.keys(LABEL) as Filter[]).filter(f => f !== "hidden" || canHide).map(f => (
              <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={cn("flex h-9 items-center gap-1.5 rounded-pill border-outline px-4 font-ui text-label font-bold", filter === f ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface")}>
                {LABEL[f]} · {n(f)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {works === null && Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-card bg-sunken" />)}
          {shown.slice(0, 300).map(w => <WorkTile key={w.id} w={w} artist={names[w.user_id]} onOpen={() => setOpen(w.id)} />)}
        </div>
        {works && shown.length === 0 && <p className="py-10 text-center text-body text-fg-2">No works here. Try another word, or switch back to All.</p>}
        {shown.length > 300 && <p className="pt-4 text-caption text-fg-3">Showing the newest 300 of {shown.length}. Search to find older ones.</p>}
      </main>

      <WorkSheet w={sel} canHide={canHide} artist={sel ? { id: sel.user_id, name: names[sel.user_id] || "the artist" } : null}
        onClose={() => setOpen(null)}
        onChanged={(id, next) => {
          setWorks(ws => (ws || []).flatMap(w => w.id !== id ? [w] : next ? [next] : []));
          if (!next) setOpen(null);
        }} />
    </AdminFrame>
  );
}
