"use client";
// Admin › Reports (Main frame X-ADMIN-REPORTS): the queue of reported
// pages, newest first, and one decision per report: Remove, Keep, or Ask
// for more. Nothing is emailed automatically: "Write to them" opens your
// own mail with the decision filled in.
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, cn } from "@/components/ui";
import { formatAgo } from "@/lib/format";
import { safeHref } from "@/lib/safe-url";
import AdminFrame from "../AdminFrame";

type Report = {
  id: number; url: string; reason: string; details: string; reporter_name: string; reporter_email: string;
  rights_holder?: boolean | null; status: "new" | "removed" | "kept" | "need_more"; decision_note: string | null; created_at: string;
};
const WHY: Record<string, string> = { copyright: "Not their work", illegal: "Breaks the law", personal: "Private details", harassment: "Harassment", other: "Something else" };
const STATUS: Record<Report["status"], string> = { new: "New", removed: "Removed", kept: "Kept", need_more: "Asked for more" };
const what = (url: string) => {
  try {
    const p = new URL(url, "https://artomango.com").pathname.split("/").filter(Boolean);
    if (p[0] === "l" || p[0] === "s") return `Label · ${p[1] || ""}`;
    if (p.length === 2) return `Work · @${p[0]}`;
    if (p.length === 1) return `Profile · @${p[0]}`;
    return url;
  } catch { return url; }
};

export default function ReportsPage() {
  const [list, setList] = useState<Report[] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().from("content_reports").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) { setErr("Reports didn't load. Is legal.sql run, and are you signed in as admin?"); setList([]); return; }
    const rows = (data || []) as Report[];
    setList(rows);
    setSel(s => s ?? rows.find(r => r.status === "new")?.id ?? rows[0]?.id ?? null);
  }, []);
  useEffect(() => { load(); }, [load]);

  const r = list?.find(x => x.id === sel) || null;
  useEffect(() => { setNote(r?.decision_note || ""); }, [r?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function decide(status: Report["status"]) {
    if (!r) return;
    setBusy(true); setErr("");
    const { error } = await createClient().from("content_reports").update({ status, decision_note: note.trim() || null }).eq("id", r.id);
    setBusy(false);
    if (error) { setErr("That didn't save. Try again."); return; }
    setList(l => (l || []).map(x => (x.id === r.id ? { ...x, status, decision_note: note.trim() || null } : x)));
    const next = list?.find(x => x.status === "new" && x.id !== r.id);
    if (next) setSel(next.id);
  }

  const mail = r ? `mailto:${encodeURIComponent(r.reporter_email)}?subject=${encodeURIComponent(`Your report #${r.id}`)}&body=${encodeURIComponent(
    `Hi ${r.reporter_name},\n\nThanks for your report about ${r.url}.\n\n${r.status === "removed" ? "We took it down." : r.status === "kept" ? "We looked at it and decided to keep it up." : r.status === "need_more" ? "We need a little more to decide. Could you send" : ""}${note ? `\n\n${note}` : ""}\n\nArtomango`)}` : "";
  const fresh = (list || []).filter(x => x.status === "new").length;

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <h1 className="font-display text-h1 leading-tight">Reports</h1>
        <p className="pt-1 text-body text-fg-2">{list === null ? " " : `${fresh} new · answer within 3 working days`}</p>
        {err && <div className="pt-4"><Alert tone="bad">{err}</Alert></div>}

        <div className="grid gap-5 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="overflow-hidden rounded-card border-outline border-line bg-surface">
            <table className="w-full text-left">
              <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
                <th className="px-4 py-3">What</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">When</th>
              </tr></thead>
              <tbody>
                {(list || []).map(x => (
                  <tr key={x.id} onClick={() => setSel(x.id)} className={cn("cursor-pointer border-b-hair border-line text-body-sm hover:bg-sunken", x.id === sel && "bg-mango-soft shadow-[inset_3px_0_0_var(--color-ink)]")}>
                    <td className="max-w-[260px] truncate px-4 py-3 font-semibold">{what(x.url)}</td>
                    <td className="px-4 py-3">{WHY[x.reason] || x.reason}</td>
                    <td className="px-4 py-3">{STATUS[x.status]}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-fg-3">{formatAgo(x.created_at, "en")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list && list.length === 0 && !err && <p className="px-4 py-10 text-center text-body text-fg-2">No reports. When someone reports a page, it shows up here and you get an email.</p>}
          </div>

          {r && (
            <section className="flex flex-col gap-4 rounded-card border-outline border-line bg-surface p-5">
              <div>
                <p className="text-caption font-bold uppercase tracking-wide text-fg-3">#{r.id} · {WHY[r.reason] || r.reason} · {STATUS[r.status]}</p>
                <h2 className="pt-1 font-display text-h2 leading-tight">{what(r.url)}</h2>
                <a href={safeHref(r.url)} target="_blank" rel="noopener" className="inline-flex items-center gap-1 break-all text-body-sm font-semibold text-fg underline">{r.url} <ExternalLink size={13} aria-hidden /></a>
              </div>
              <blockquote className="rounded-control bg-sunken p-3 text-body">“{r.details}”</blockquote>
              <p className="text-body-sm text-fg-2">
                From {r.reporter_name} ({r.reporter_email}) · {formatAgo(r.created_at, "en")}
                {r.rights_holder ? " · says it's their work or acts for the artist" : ""}
              </p>
              <label className="flex flex-col gap-1.5">
                <span className="text-label font-semibold">What you decided and why</span>
                <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="Taken down: the reporter showed the original post from 2024."
                  className="rounded-control border-outline border-ink bg-surface p-3 text-body" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => decide("removed")} className="am-press h-11 rounded-pill border-outline border-ink bg-mango px-5 text-label font-bold shadow-hard-1">Removed</button>
                <button type="button" disabled={busy} onClick={() => decide("kept")} className="am-press h-11 rounded-pill border-outline border-ink bg-surface px-5 text-label font-semibold">Keep</button>
                <button type="button" disabled={busy} onClick={() => decide("need_more")} className="am-press h-11 rounded-pill border-outline border-ink bg-surface px-5 text-label font-semibold">Ask for more</button>
                <a href={mail} className="am-press inline-flex h-11 items-center gap-2 rounded-pill px-4 text-label font-semibold text-fg underline"><Mail size={16} aria-hidden /> Write to them</a>
              </div>
              <p className="text-caption text-fg-3">“Removed” records the decision: take the page down first (open it above). No email goes out by itself; “Write to them” opens your mail with the decision filled in.</p>
            </section>
          )}
        </div>
      </main>
    </AdminFrame>
  );
}
