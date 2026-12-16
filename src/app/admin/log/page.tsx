"use client";
// Admin › Log: every change an admin made to other people's things, newest
// first. Written by the database (admin_log_row trigger), never by the app,
// and nobody can edit or delete it.
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Alert } from "@/components/ui";
import { formatAgo } from "@/lib/format";
import AdminFrame from "../AdminFrame";

type Entry = { id: number; at: string; admin_id: string | null; action: "insert" | "update" | "delete"; target: string; target_id: string | null; changed: Record<string, unknown> | null };

const STATUS: Record<string, string> = { removed: "Removed", kept: "Kept", need_more: "Asked for more", new: "New" };

function describe(e: Entry): string {
  const c = e.changed || {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(c, k);
  switch (e.target) {
    case "artworks":
      if (e.action === "delete") return "Deleted a work";
      if (has("hidden_by_admin")) return c.hidden_by_admin ? "Hid a work" : "Showed a work again";
      return "Changed a work";
    case "profiles":
      if (e.action === "delete") return "Deleted an account";
      if (has("role")) return `Changed role to ${String(c.role)}`;
      return "Changed a profile";
    case "content_reports":
      if (has("status")) return `Report: ${STATUS[String(c.status)] || String(c.status)}`;
      return e.action === "delete" ? "Deleted a report" : "Changed a report";
    case "open_calls":
      if (e.action === "insert") return "Added an open call";
      if (e.action === "delete") return "Deleted an open call";
      if (has("published")) return c.published ? "Published an open call" : "Unpublished an open call";
      return "Changed an open call";
    case "wish_places":
      if (e.action === "insert") return "Added a place";
      if (e.action === "delete") return "Deleted a place";
      if (has("published")) return c.published ? "Made a place live" : "Took a place down";
      return "Changed a place";
    case "site_content":
    case "campaign_slides":
      return "Changed the home page";
    default:
      return `${e.action} ${e.target}`;
  }
}

function linkOf(e: Entry): string | null {
  if (!e.target_id || e.action === "delete") return null;
  if (e.target === "profiles") return `/admin/people/${e.target_id}`;
  if (e.target === "wish_places") return `/admin/places/${e.target_id}`;
  if (e.target === "content_reports") return "/admin/reports";
  if (e.target === "open_calls") return "/admin/calls";
  if (e.target === "site_content" || e.target === "campaign_slides") return "/admin/home";
  return null;
}

const keys = (c: Entry["changed"]) => Object.keys(c || {}).filter(k => !["updated_at"].includes(k)).slice(0, 4).join(", ");

export default function LogPage() {
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    const sb = createClient();
    sb.from("admin_log").select("*").order("at", { ascending: false }).limit(300).then(async ({ data, error }) => {
      if (error) { setErr("The log isn't switched on yet. Run database/migrations/20261219_admin_2fa.sql in Supabase."); setRows([]); return; }
      const list = (data || []) as Entry[];
      setRows(list);
      const ids = Array.from(new Set(list.map(r => r.admin_id).filter(Boolean))) as string[];
      if (ids.length) {
        const { data: p } = await sb.from("profiles").select("id, full_name, username").in("id", ids);
        setNames(Object.fromEntries((p || []).map(x => [x.id, x.full_name || `@${x.username}`])));
      }
    });
  }, []);

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
        <h1 className="font-display text-[32px] font-extrabold leading-none">Log</h1>
        <p className="mt-2 text-body text-fg-3">Every change made in admin to other people&rsquo;s things. Kept by the database; nobody can edit it.</p>
        {err && <div className="mt-4"><Alert tone="info">{err}</Alert></div>}
        {rows === null && <p className="mt-6 text-body text-fg-3">Loading…</p>}
        {rows && rows.length === 0 && !err && <p className="mt-6 text-body text-fg-3">Nothing yet. Hiding a work, changing a role or deciding a report shows up here.</p>}
        {rows && rows.length > 0 && (
          <ul className="mt-5 divide-y divide-line overflow-hidden rounded-card border-outline border-line bg-surface">
            {rows.map(r => {
              const href = linkOf(r);
              const what = describe(r);
              return (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
                  <span className="w-28 shrink-0 text-caption tabular-nums text-fg-3" title={new Date(r.at).toLocaleString("en-GB", { timeZone: "Europe/Prague" })}>{formatAgo(r.at, "en")}</span>
                  <span className="min-w-0 flex-1 text-body font-semibold">
                    {href ? <Link href={href} className="underline-offset-2 hover:underline">{what}</Link> : what}
                    {r.action === "update" && keys(r.changed) && <span className="ml-2 text-caption font-normal text-fg-3">{keys(r.changed)}</span>}
                  </span>
                  <span className="text-caption text-fg-3">{(r.admin_id && names[r.admin_id]) || "Admin"}</span>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </AdminFrame>
  );
}
