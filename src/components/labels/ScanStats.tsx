"use client";
// "Scans": what happened at the labels for a work (or a set of labels).
// Totals for anyone who manages the labels; the artist also sees the people
// who chose to follow or write. Scans are counted, people are not tracked.
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { QrCode as QrIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, ButtonLink, Card, Skeleton, cn } from "@/components/ui";
import { type Summary, type WallLabel, loadStats, summarize } from "@/lib/labels";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEK_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const BANDS = ["Morning", "Afternoon", "Evening", "Night"];

type Person = { id: string; name: string; avatar?: string | null; username?: string | null; what: string; when: string };

export function ScanStats({ artworkId, labelIds, showPeople, makeHref, title = "Scans", compact }: {
  artworkId?: string; labelIds?: string[]; showPeople?: boolean; makeHref?: string; title?: string;
  /** For a narrow column: one column, smaller numbers. */
  compact?: boolean;
}) {
  const [labels, setLabels] = useState<Pick<WallLabel, "id" | "code" | "place_name">[] | null>(null);
  const [sum, setSum] = useState<Summary | null>(null);
  const [byLabel, setByLabel] = useState<Record<string, number>>({});
  const [month, setMonth] = useState<Record<string, number>>({});
  const [people, setPeople] = useState<Person[]>([]);
  // Weekday × part of day (Prague time), for the grid and the insights.
  const [grid, setGrid] = useState<number[][]>([]);

  useEffect(() => {
    const sb = createClient();
    (async () => {
      let q = sb.from("wall_labels").select("id, code, place_name");
      if (labelIds) q = q.in("id", labelIds.length ? labelIds : ["00000000-0000-0000-0000-000000000000"]);
      else if (artworkId) q = q.eq("artwork_id", artworkId);
      const { data } = await q;
      const ls = (data || []) as Pick<WallLabel, "id" | "code" | "place_name">[];
      setLabels(ls);
      const rows = await loadStats(sb, ls.map(l => l.id));
      setSum(summarize(rows));
      const per: Record<string, number> = {};
      const last30: Record<string, number> = {};
      const since = Date.now() - 30 * 864e5;
      rows.forEach(r => {
        if (r.action !== "scan") return;
        per[r.label_id] = (per[r.label_id] || 0) + r.n;
        if (new Date(r.hour).getTime() > since) last30[r.label_id] = (last30[r.label_id] || 0) + r.n;
      });
      setByLabel(per);
      setMonth(last30);
      const g = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
      const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Prague", weekday: "short", hour: "numeric", hourCycle: "h23" });
      const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      rows.forEach(r => {
        if (r.action !== "scan") return;
        const parts = fmt.formatToParts(new Date(r.hour));
        const d = DAYS.indexOf(parts.find(x => x.type === "weekday")?.value || "");
        const h = Number(parts.find(x => x.type === "hour")?.value || 0);
        if (d < 0) return;
        g[d][h >= 6 && h < 12 ? 0 : h >= 12 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3] += r.n;
      });
      setGrid(g);

      if (!showPeople || !ls.length) return;
      // Signed-in people who followed or wrote from a label.
      const { data: acts } = await sb.from("label_scans").select("person_id, action, hour").in("label_id", ls.map(l => l.id))
        .in("action", ["follow", "ask", "buy"]).not("person_id", "is", null).order("hour", { ascending: false }).limit(20);
      const ids = Array.from(new Set(((acts || []) as { person_id: string }[]).map(a => a.person_id)));
      const { data: ps } = ids.length ? await sb.from("profiles").select("id, full_name, avatar_url, username").in("id", ids) : { data: [] };
      const prof = new Map(((ps || []) as { id: string; full_name: string | null; avatar_url: string | null; username: string | null }[]).map(p => [p.id, p]));
      const list: Person[] = ((acts || []) as { person_id: string; action: string; hour: string }[]).map(a => {
        const p = prof.get(a.person_id);
        return { id: a.person_id + a.hour + a.action, name: p?.full_name || "Someone", avatar: p?.avatar_url, username: p?.username,
          what: a.action === "follow" ? "followed you" : a.action === "buy" ? "would like to buy it" : "asked about it", when: a.hour };
      });
      // Visitors without an account who wrote: their messages carry the label.
      const { data: convos } = await sb.from("conversations").select("id, guest_name, created_at, context_meta")
        .in("context_meta->>label", ls.map(l => l.code)).is("participant_a", null).order("created_at", { ascending: false }).limit(10);
      ((convos || []) as { id: string; guest_name: string | null; created_at: string; context_meta: { buy?: boolean } | null }[]).forEach(c => {
        list.push({ id: c.id, name: c.guest_name || "A visitor", what: c.context_meta?.buy ? "would like to buy it" : "asked about it", when: c.created_at });
      });
      list.sort((a, b) => (a.when < b.when ? 1 : -1));
      setPeople(list.slice(0, 8));
    })();
  }, [artworkId, labelIds, showPeople]);

  if (!labels || !sum) return <Skeleton className="h-40 w-full rounded-card" />;

  if (!labels.length) {
    return (
      <Card padding="lg" className={cn("flex flex-col gap-3", !compact && "sm:flex-row sm:items-center sm:justify-between")}>
        <div className="flex flex-col gap-1">
          <h3 className="font-ui text-body font-semibold text-fg">No wall label yet</h3>
          <p className="max-w-prose font-ui text-body-sm text-fg-2">Print a label with a QR code for wherever this work hangs. You'll see here how often people scan it.</p>
        </div>
        {makeHref && <ButtonLink href={makeHref} variant="secondary" className="shrink-0"><QrIcon size={15} aria-hidden /> Make a label</ButtonLink>}
      </Card>
    );
  }

  const maxG = Math.max(1, ...grid.flat());
  // Up to three plain insights, only once there is enough to say (30 scans).
  const insights: string[] = [];
  if (sum.scans >= 30 && grid.length) {
    let bd = 0, bb = 0;
    grid.forEach((row, d) => row.forEach((n, i) => { if (n > grid[bd][bb]) { bd = d; bb = i; } }));
    insights.push(`Most scans come on ${WEEK_LONG[bd]} ${BANDS[bb].toLowerCase()}s.`);
  }
  const maxD = Math.max(1, ...sum.byDay);

  // Places: labels in the same place count together ("By place", and the headline).
  const places = new Map<string, { all: number; month: number }>();
  labels.forEach(l => {
    const k = l.place_name?.trim() || "No place given";
    const x = places.get(k) || { all: 0, month: 0 };
    x.all += byLabel[l.id] || 0; x.month += month[l.id] || 0;
    places.set(k, x);
  });
  const placeList = Array.from(places.entries()).sort((a, b) => b[1].all - a[1].all);
  const top = placeList.filter(([k]) => k !== "No place given").sort((a, b) => b[1].month - a[1].month)[0];
  const maxP = Math.max(1, ...placeList.map(([, v]) => v.all));
  const dayStart = new Date(Date.now() - 27 * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  if (sum.scans >= 30 && top && sum.scans) {
    const share = Math.round((places.get(top[0])!.all / sum.scans) * 100);
    if (share < 100) insights.push(`${top[0]} brings ${share}% of all scans.`);
  }
  if (sum.scans >= 30) {
    const acted = Math.round(((sum.follow + sum.ask + sum.buy) / sum.scans) * 100);
    insights.push(acted > 0 ? `${acted}% of scans end in a follow or a question.` : "Nobody has followed or asked yet. A price on the label often helps.");
  }
  const funnel = [
    { name: "Scanned", n: sum.scans },
    { name: "Opened the passport", n: sum.passport },
    { name: "Followed", n: sum.follow },
    { name: "Asked or offered", n: sum.ask + sum.buy },
  ];

  return (
    <Card padding="lg" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h3 className="font-display text-h3 leading-tight text-fg">{title}</h3>
        {makeHref && <ButtonLink href={makeHref} variant="ghost" size="sm"><QrIcon size={14} aria-hidden /> Labels</ButtonLink>}
      </div>
      {top && top[1].month > 0 && (
        <p className="text-balance font-ui text-body font-semibold text-fg">
          Looked at {top[1].month} {top[1].month === 1 ? "time" : "times"} at {top[0]} in the last 30 days.
        </p>
      )}
      <div className={cn("flex flex-wrap", compact ? "gap-6" : "gap-8")}>
        <Big n={sum.scans} label="scans so far" small={compact} />
        <Big n={sum.week} label="in the last 7 days" small={compact} />
        <Big n={sum.follow} label="new followers" small={compact} />
      </div>

      {insights.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-control bg-mango-soft p-3">
          {insights.slice(0, 3).map(x => <li key={x} className="font-ui text-body-sm font-semibold text-fg">{x}</li>)}
        </ul>
      )}

      {sum.scans > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-ui text-label font-semibold text-fg">Last 4 weeks</span>
          <div className="flex h-16 items-end gap-[3px]" role="img" aria-label={`Scans per day for the last 4 weeks: ${sum.byDay.reduce((a, b) => a + b, 0)} in all`}>
            {sum.byDay.map((n, d) => (
              <span key={d} title={`${new Date(Date.now() - (27 - d) * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${n}`}
                className={d === 27 ? "bg-mango" : "bg-ink"} style={{ flex: 1, height: `${n ? Math.max(6, (n / maxD) * 100) : 2}%`, opacity: n ? 1 : 0.15, borderRadius: "2px 2px 0 0" }} />
            ))}
          </div>
          <div className="flex justify-between font-ui text-caption tabular-nums text-fg-3"><span>{dayStart}</span><span>Today</span></div>
        </div>
      )}

      {sum.scans > 0 ? (
        <div className={cn("grid gap-6", !compact && "md:grid-cols-2")}>
          <div className="flex flex-col gap-2">
            <span className="font-ui text-label font-semibold text-fg">When people scan</span>
            <div className="grid grid-cols-[2.5rem_repeat(4,1fr)] gap-1 font-ui text-caption text-fg-3" role="img" aria-label="Scans by day of the week and part of the day">
              <span />{BANDS.map(b => <span key={b} className="text-center">{b}</span>)}
              {grid.map((row, d) => (
                <Fragment key={d}>
                  <span className="self-center">{WEEK[d]}</span>
                  {row.map((n, i) => (
                    <span key={i} title={`${WEEK[d]} ${BANDS[i].toLowerCase()} · ${n}`} className={cn("h-6 rounded-[4px]", n === maxG && n > 0 ? "bg-mango outline outline-1 outline-ink" : "bg-ink")}
                      style={{ opacity: n === maxG && n > 0 ? 1 : n ? 0.15 + 0.75 * (n / maxG) : 0.06 }} />
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="font-ui text-label font-semibold text-fg">What they did next</span>
            <ul className="flex flex-col gap-2">
              {funnel.map(f => (
                <li key={f.name} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 font-ui text-body-sm text-fg-2">
                  <span className="truncate">{f.name}</span>
                  <span className="h-2 rounded-pill bg-sunken"><span className="block h-2 rounded-pill bg-ink" style={{ width: `${sum.scans ? Math.min(100, (f.n / sum.scans) * 100) : 0}%` }} /></span>
                  <span className="text-right tabular-nums text-fg">{f.n}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <p className="font-ui text-body-sm text-fg-3">No scans yet. Once the label is on the wall, every scan shows up here within a minute.</p>
      )}

      {placeList.length > 1 && (
        <div className="flex flex-col gap-2">
          <span className="font-ui text-label font-semibold text-fg">By place</span>
          <ul className="flex flex-col gap-2">
            {placeList.map(([name, v]) => (
              <li key={name} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 font-ui text-body-sm">
                <span className="truncate text-fg">{name}</span>
                <span className="h-2 rounded-pill bg-sunken"><span className="block h-2 rounded-pill bg-ink" style={{ width: `${(v.all / maxP) * 100}%` }} /></span>
                <span className="text-right tabular-nums text-fg-2">{v.all} <span className="text-fg-3">· {v.month} in 30 days</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showPeople && people.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-ui text-label font-semibold text-fg">People who reached out</span>
          <ul className="flex flex-col gap-2">
            {people.map(p => (
              <li key={p.id} className="flex items-center gap-3 font-ui text-body-sm">
                <Avatar name={p.name} src={p.avatar || undefined} size="sm" />
                <span className="min-w-0 flex-1 truncate">
                  {p.username ? <Link href={`/${p.username}`} className="font-semibold text-fg hover:underline">{p.name}</Link> : <span className="font-semibold text-fg">{p.name}</span>}
                  <span className="text-fg-2"> {p.what}</span>
                </span>
                <span className="shrink-0 font-ui text-caption text-fg-3">{new Date(p.when).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/inbox" className="self-start font-ui text-caption font-semibold text-fg-2 underline underline-offset-2 hover:text-fg">Answer them in Messages</Link>
        </div>
      )}

      <p className="font-ui text-caption text-fg-3">We count scans, not people: no cookies, addresses or devices are kept. A name shows only when someone chooses to follow you or write.</p>
    </Card>
  );
}

function Big({ n, label, small }: { n: number; label: string; small?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className={cn("font-display leading-none tabular-nums text-fg", small ? "text-h1" : "text-display")}>{n}</span>
      <span className="font-ui text-caption text-fg-3">{label}</span>
    </div>
  );
}
