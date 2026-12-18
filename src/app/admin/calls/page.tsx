"use client";
// Admin › Open calls: the calls artists see in their feed. Live, drafts and
// closed in one table, with how many artists put each in their Planner.
// Add and change in the same editor artists' admins used before.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Sheet, Switch, cn } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { CallEditor } from "@/components/calls/CallEditor";
import { type OpenCall, closesLine, daysLeft, kindName, loadCalls, regionName, todayIso } from "@/lib/open-calls";
import { safeHref } from "@/lib/safe-url";
import AdminFrame from "../AdminFrame";

type Filter = "live" | "soon" | "drafts" | "closed" | "all";
const LABEL: Record<Filter, string> = { live: "Live", soon: "Closing in 2 weeks", drafts: "Drafts", closed: "Closed", all: "All" };

export default function AdminCallsPage() {
  const [calls, setCalls] = useState<OpenCall[] | null>(null);
  const [saves, setSaves] = useState<Record<string, number>>({});
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState<Filter>("live");
  const [editing, setEditing] = useState<OpenCall | "new" | null>(null);
  const today = todayIso();

  const load = useCallback(async () => {
    const sb = createClient();
    const [list, s] = await Promise.all([loadCalls(sb, { all: true }), sb.rpc("open_call_saves")]);
    if (!list) { setMissing(true); setCalls([]); return; }
    setCalls(list);
    setSaves(Object.fromEntries(((s.data || []) as { call_id: string; n: number }[]).map(x => [x.call_id, Number(x.n)])));
  }, []);
  useEffect(() => { load(); }, [load]);
  // Today's tile opens this list already filtered (?f=soon).
  useEffect(() => { const f = new URLSearchParams(window.location.search).get("f") as Filter | null; if (f && ["live", "soon", "drafts", "closed", "all"].includes(f)) setFilter(f); }, []);

  const test = useCallback((c: OpenCall, f: Filter) =>
    f === "all" ? true : f === "drafts" ? !c.published : f === "closed" ? c.published && c.deadline < today
      : f === "soon" ? c.published && c.deadline >= today && daysLeft(c.deadline, today) <= 14
      : c.published && c.deadline >= today, [today]);
  const n = (f: Filter) => (calls || []).filter(c => test(c, f)).length;
  const shown = useMemo(() => {
    const list = (calls || []).filter(c => test(c, filter));
    return filter === "closed" ? list.reverse() : list;
  }, [calls, filter, test]);

  // Taking a live call off asks first (round 2 testers: one click hid a call
  // 7 artists had in their Planners). Putting one on needs no question.
  const [off, setOff] = useState<OpenCall | null>(null);
  async function publish(c: OpenCall, on: boolean) {
    setCalls(cs => (cs || []).map(x => x.id === c.id ? { ...x, published: on } : x));
    const { error } = await createClient().from("open_calls").update({ published: on }).eq("id", c.id);
    if (error) setCalls(cs => (cs || []).map(x => x.id === c.id ? { ...x, published: !on } : x));
  }

  const totalSaves = Object.values(saves).reduce((a, b) => a + b, 0);
  const tiles = [
    { label: "Live", value: n("live"), sub: "artists see these" },
    { label: "Closing in 2 weeks", value: n("soon"), sub: "remind artists" },
    { label: "Drafts", value: n("drafts"), sub: "not shown yet" },
    { label: "In Planners", value: totalSaves, sub: "times artists saved a call" },
  ];

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-h1 leading-tight">Open calls</h1>
            <p className="pt-1 text-body text-fg-2">Calls, grants, residencies and prizes in artists&rsquo; feed. Soonest deadline first.</p>
          </div>
          <Button variant="primary" onClick={() => setEditing("new")}><Plus size={16} aria-hidden /> Add an open call</Button>
        </div>
        {missing && <div className="pt-4"><Alert tone="bad">Open calls aren&rsquo;t switched on. Run database/migrations/20261126_artist_value.sql in Supabase.</Alert></div>}

        <div className="grid grid-cols-2 gap-3 pt-5 md:grid-cols-4">
          {tiles.map(x => (
            <div key={x.label} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">
              <span className="text-label font-bold text-fg-2">{x.label}</span>
              <b className="font-display text-[40px] font-black leading-10 tabular-nums">{calls ? x.value : "–"}</b>
              <span className="text-label font-semibold text-fg-2">{x.sub}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-5" role="group" aria-label="Show">
          {(Object.keys(LABEL) as Filter[]).map(f => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={cn("flex h-9 items-center rounded-pill border-outline px-4 font-ui text-label font-bold", filter === f ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface")}>
              {LABEL[f]} · {n(f)}
            </button>
          ))}
        </div>

        <div className="mt-4 overflow-x-auto rounded-card border-outline border-line bg-surface">
          <table className="w-full min-w-[900px] text-left">
            <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
              <th className="px-4 py-3">Call</th><th className="px-3 py-3">Kind</th><th className="px-3 py-3">Where</th><th className="px-3 py-3">Deadline</th>
              <th className="px-3 py-3 text-right">In Planners</th><th className="px-3 py-3">Shown</th><th className="px-4 py-3" />
            </tr></thead>
            <tbody>
              {shown.map(c => {
                const closed = c.deadline < today;
                return (
                  <tr key={c.id} className="border-b-hair border-line text-body-sm hover:bg-sunken">
                    <td className="max-w-[360px] px-4 py-2.5">
                      <button type="button" onClick={() => setEditing(c)} className="flex min-w-0 flex-col text-left">
                        <b className="truncate font-semibold hover:underline">{c.title}</b>
                        <span className="truncate text-caption text-fg-3">{c.organizer || "—"}{c.award ? ` · ${c.award}` : ""}</span>
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">{kindName(c.kind)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-fg-2">{[c.place, regionName(c.region)].filter(Boolean).join(" · ")}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className={cn("font-semibold", !closed && daysLeft(c.deadline, today) <= 14 && "text-fg", closed && "text-fg-3")}>{formatDate(c.deadline, "en")}</span>
                      <span className="block text-caption text-fg-3">{closed ? "Closed" : closesLine(c.deadline, today)}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-display text-[18px] font-extrabold tabular-nums">{saves[c.id] || 0}</td>
                    <td className="px-3 py-2.5"><Switch checked={c.published} onChange={v => (v ? publish(c, true) : setOff(c))} label={`Show ${c.title} to artists`} /></td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <a href={safeHref(c.url)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-label font-semibold underline">Link <ExternalLink size={12} aria-hidden /></a>
                      <button type="button" onClick={() => setEditing(c)} className="ml-4 text-label font-semibold underline">Change</button>
                    </td>
                  </tr>
                );
              })}
              {calls && shown.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-body-sm text-fg-2">
                  {filter === "live" ? <>No live calls. <button type="button" onClick={() => setEditing("new")} className="font-semibold text-fg underline">Add one</button>: artists see it straight away.</> : "Nothing here."}
                </td></tr>
              )}
              {calls === null && <tr><td colSpan={7} className="px-4 py-8 text-center text-body-sm text-fg-3">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
      {editing && <CallEditor call={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      <Sheet open={!!off} onClose={() => setOff(null)} title={off ? `Take “${off.title}” off for artists?` : ""}
        description={off ? [
          saves[off.id] ? `${saves[off.id]} artist${saves[off.id] === 1 ? " has" : "s have"} it in their Planner; it stays there, but artists can't find it in Open calls any more.` : "Artists can't find it in Open calls any more.",
          "It moves to Drafts. You can show it again at any time.",
        ].join(" ") : undefined}
        footer={<><Button variant="ghost" onClick={() => setOff(null)}>Keep it shown</Button><Button variant="danger" onClick={() => { if (off) publish(off, false); setOff(null); }}>Take it off</Button></>} />
    </AdminFrame>
  );
}
