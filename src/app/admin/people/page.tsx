"use client";
// Admin › People: everyone on Artomango in one list. Search by name,
// username or email, filter by role, click a person for their page.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Avatar, cn } from "@/components/ui";
import { formatAgo, formatDate } from "@/lib/format";
import { type Person, ROLES, SQL_FILE, loadPeople, nameOf, roleName, roleOf } from "@/lib/admin";
import AdminFrame from "../AdminFrame";

type Filter = "all" | "artist" | "venue" | "curator" | "new";
type Sort = "joined" | "seen" | "works";

const WEEK = 7 * 864e5;

export default function AdminPeoplePage() {
  const router = useRouter();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [full, setFull] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("joined");

  // Today's tiles link here already filtered: ?f=artist&new=1 is "artists who joined in the last 7 days".
  const [onlyNew, setOnlyNew] = useState(false);
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    const f = u.get("f") as Filter | null;
    if (f && ["all", "artist", "venue", "curator", "new"].includes(f)) setFilter(f);
    setOnlyNew(u.get("new") === "1");
    loadPeople(createClient()).then(r => { setPeople(r.people); setFull(r.full); });
  }, []);

  const isNew = (p: Person) => Date.now() - new Date(p.created_at).getTime() < WEEK;
  const test = (p: Person, f: Filter) =>
    f === "all" ? true : f === "new" ? isNew(p) : roleOf(p.role) === f;
  // "nova" finds "Nováková": search ignores accents and case.
  const plain = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const n = (f: Filter) => (people || []).filter(p => test(p, f)).length;

  const shown = useMemo(() => {
    const words = plain(q.trim()).split(/\s+/).filter(Boolean);
    const list = (people || []).filter(p => test(p, filter) && (!onlyNew || isNew(p))).filter(p => {
      if (!words.length) return true;
      const hay = plain([p.full_name, p.username, p.email, p.location].filter(Boolean).join(" "));
      return words.every(w => hay.includes(w.replace(/^@/, "")));
    });
    return list.sort((a, b) =>
      sort === "works" ? (b.works || 0) - (a.works || 0)
        : sort === "seen" ? (b.last_sign_in_at || "").localeCompare(a.last_sign_in_at || "")
        : b.created_at.localeCompare(a.created_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, q, filter, sort, onlyNew]);

  const tiles = [
    { label: "People", value: n("all"), sub: "everyone" },
    ...ROLES.map(r => ({ label: r.plural, value: n(r.key), sub: `${(people || []).filter(p => roleOf(p.role) === r.key && Date.now() - new Date(p.created_at).getTime() < WEEK).length} new in the last 7 days` })),
    { label: "Joined in the last 7 days", value: n("new"), sub: "all roles" },
  ];

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <h1 className="font-display text-h1 leading-tight">People</h1>
        <p className="pt-1 text-body text-fg-2">Artists, venues and curators. Click someone to see their works and look after their account.</p>
        {!full && people && <div className="pt-4"><Alert tone="info">Emails, last sign-in and works counts show once <code>{SQL_FILE}</code> is run in Supabase.</Alert></div>}

        <div className="grid grid-cols-2 gap-3 pt-5 md:grid-cols-5">
          {tiles.map(x => (
            <div key={x.label} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">
              <span className="text-label font-bold text-fg-2">{x.label}</span>
              <b className="font-display text-[40px] font-black leading-10 tabular-nums">{people ? x.value : "–"}</b>
              <span className="text-label font-semibold text-fg-2">{x.sub}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-5">
          <label className="flex h-10 min-w-[240px] flex-1 items-center gap-2 rounded-pill border-outline border-line bg-surface px-4 focus-within:border-ink md:max-w-[380px]">
            <Search size={16} aria-hidden className="text-fg-3" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={full ? "Name, @username or email" : "Name or @username"} aria-label="Search people"
              className="min-w-0 flex-1 bg-transparent text-body outline-none" />
          </label>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
            {(["all", "artist", "venue", "curator", "new"] as Filter[]).map(f => (
              <button key={f} type="button" onClick={() => { setFilter(f); setOnlyNew(false); }} aria-pressed={filter === f}
                className={cn("flex h-9 items-center rounded-pill border-outline px-4 font-ui text-label font-bold", filter === f ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface")}>
                {{ all: "All", artist: "Artists", venue: "Venues", curator: "Curators", new: "New, last 7 days" }[f]} · {n(f)}
              </button>
            ))}
          </div>
          <label className="ml-auto flex items-center gap-2 text-label font-semibold text-fg-2">
            Sort
            <select value={sort} onChange={e => setSort(e.target.value as Sort)} className="h-9 rounded-control border-outline border-line bg-surface px-2 text-label font-bold text-fg">
              <option value="joined">Newest</option>
              {full && <option value="seen">Last signed in</option>}
              {full && <option value="works">Most works</option>}
            </select>
          </label>
        </div>

        <div className="mt-4 overflow-x-auto rounded-card border-outline border-line bg-surface">
          <table className="w-full min-w-[820px] text-left">
            <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
              <th className="px-4 py-3">Person</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Where</th>
              {full && <th className="px-3 py-3 text-right">Works</th>}
              <th className="px-3 py-3">Joined</th>{full && <th className="px-4 py-3">Last signed in</th>}
            </tr></thead>
            <tbody>
              {shown.slice(0, 400).map(p => (
                <tr key={p.id} onClick={() => router.push(`/admin/people/${p.id}`)} className="cursor-pointer border-b-hair border-line text-body-sm hover:bg-sunken">
                  <td className="px-4 py-2.5">
                    <Link href={`/admin/people/${p.id}`} onClick={e => e.stopPropagation()} className="flex items-center gap-3">
                      <Avatar name={nameOf(p)} src={p.avatar_url} size="md" />
                      <span className="flex min-w-0 flex-col">
                        <b className="truncate font-semibold">{nameOf(p)}</b>
                        <span className="truncate text-caption text-fg-3">{p.username ? `@${p.username}` : "no username"}{p.email ? ` · ${p.email}` : ""}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={cn("whitespace-nowrap rounded-pill px-2 py-0.5 text-caption font-bold",
                      roleOf(p.role) === "venue" ? "bg-ink text-on-inverse" : roleOf(p.role) === "curator" ? "border-hair border-ink" : roleOf(p.role) === "admin" ? "bg-mango" : "bg-sunken")}>
                      {roleName(p.role)}
                    </span>
                  </td>
                  <td className="max-w-[200px] truncate px-3 py-2.5 text-fg-2">{p.location || "—"}</td>
                  {full && (
                    <td className="px-3 py-2.5 text-right font-display text-[18px] font-extrabold tabular-nums">
                      {p.works ?? 0}{p.hidden_works ? <span className="pl-1 text-caption font-bold text-bad" title="Hidden by you">({p.hidden_works} hidden)</span> : null}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2.5 text-fg-2">{formatDate(p.created_at, "en")}</td>
                  {full && <td className="whitespace-nowrap px-4 py-2.5 text-fg-2">{p.last_sign_in_at ? formatAgo(p.last_sign_in_at, "en") : "never"}</td>}
                </tr>
              ))}
              {people && shown.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-body-sm text-fg-3">Nobody matches. Try part of a name, or switch back to All.</td></tr>}
              {people === null && <tr><td colSpan={6} className="px-4 py-8 text-center text-body-sm text-fg-3">Loading…</td></tr>}
            </tbody>
          </table>
          {shown.length > 400 && <p className="px-4 py-3 text-caption text-fg-3">Showing the first 400 of {shown.length}. Search to find someone.</p>}
        </div>
      </main>
    </AdminFrame>
  );
}
