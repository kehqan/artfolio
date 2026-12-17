"use client";
// Admin › Places › one place (Kasra 2026-12-16): its profile and the survey
// results. How many artists asked, kept and saw it, the works they offered
// (most offered first), asks per week and who they are. Move it along the
// steps, print the pitch card, or edit it. A place an artist suggested opens
// as a review: put it live (they're credited as its scout), edit it first,
// merge it into a place we already have, or set it aside.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Copy, Pencil, Printer, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, cn } from "@/components/ui";
import { formatAgo, formatKc } from "@/lib/format";
import { WallArt } from "@/components/places/WallArt";
import { pitchHref, type WishStatus } from "@/lib/wish";
import AdminFrame from "../../AdminFrame";
import { Editor, STEP, blank, suggestedOf, type Counts, type Place } from "../Editor";

type Work = { artwork_id: string; title: string; image: string | null; medium: string | null; width_cm: number | null; height_cm: number | null; price: number | null; sale_method: string | null; artist_name: string | null; artist_username: string | null; n: number };
type Person = { id: string; name: string; username: string | null; kind: "ask" | "keep"; works: number; at: string };

export default function AdminPlacePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";
  const [place, setPlace] = useState<Place | null>(null);
  const [counts, setCounts] = useState<Counts | undefined>();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [weeks, setWeeks] = useState<number[]>([]);
  const [names, setNames] = useState<Record<string, { name: string; username: string | null }>>({});
  const [others, setOthers] = useState<{ id: string; name: string }[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [editing, setEditing] = useState(isNew);
  const [mergeInto, setMergeInto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    setMe(user?.id || null);
    if (isNew) { setPlace(blank()); return; }
    const { data, error } = await sb.from("wish_places").select("*").eq("id", id).maybeSingle();
    if (error || !data) { setErr("This place isn't here any more."); return; }
    const p = { ...(data as Place), photos: (data as Place).photos || [], tags: (data as Place).tags || [] };
    setPlace(p);
    const [{ data: c }, { data: w }, { data: asks }, { data: keeps }, { data: all }] = await Promise.all([
      sb.rpc("admin_wish_places"),
      sb.rpc("admin_wish_works", { p_place: id }),
      sb.from("wish_asks").select("artist_id, artwork_ids, created_at, updated_at").eq("place_id", id).order("updated_at", { ascending: false }),
      sb.from("wish_keeps").select("artist_id, created_at").eq("place_id", id).order("created_at", { ascending: false }),
      sb.from("wish_places").select("id, name").neq("id", id).eq("published", true).order("name"),
    ]);
    setCounts(((c || []) as Counts[]).find(x => x.id === id));
    setWorks((w || []) as Work[]);
    setOthers((all || []) as { id: string; name: string }[]);
    const a = (asks || []) as { artist_id: string; artwork_ids: string[]; created_at: string; updated_at: string }[];
    const k = ((keeps || []) as { artist_id: string; created_at: string }[]).filter(x => !a.some(y => y.artist_id === x.artist_id));
    // Asks per week, the last 8 weeks (this week last).
    const now = Date.now(), wk = 7 * 864e5;
    setWeeks(Array.from({ length: 8 }, (_, i) => a.filter(x => { const d = now - new Date(x.created_at).getTime(); return d >= (7 - i) * wk && d < (8 - i) * wk; }).length));
    const ids = Array.from(new Set([...a.map(x => x.artist_id), ...k.map(x => x.artist_id), p.found_by, p.venue_id].filter(Boolean))) as string[];
    const nm: Record<string, { name: string; username: string | null }> = {};
    if (ids.length) {
      const { data: ps } = await sb.from("profiles").select("id, full_name, username").in("id", ids.slice(0, 400));
      for (const x of (ps || []) as { id: string; full_name: string | null; username: string | null }[]) nm[x.id] = { name: x.full_name || x.username || "An artist", username: x.username };
    }
    setNames(nm);
    setPeople([
      ...a.map(x => ({ id: x.artist_id, name: nm[x.artist_id]?.name || "An artist", username: nm[x.artist_id]?.username || null, kind: "ask" as const, works: x.artwork_ids.length, at: x.updated_at })),
      ...k.map(x => ({ id: x.artist_id, name: nm[x.artist_id]?.name || "An artist", username: nm[x.artist_id]?.username || null, kind: "keep" as const, works: 0, at: x.created_at })),
    ].sort((x, y) => y.at.localeCompare(x.at)));
  }, [id, isNew]);
  useEffect(() => { load(); }, [load]);

  async function update(patch: Partial<Place>, confirmOpen = true) {
    if (!place) return false;
    const waiting = (counts?.asks || 0) + (counts?.keeps || 0);
    if (confirmOpen && patch.status === "open" && place.status !== "open" && place.published && waiting > 0
        && !window.confirm(`Turn "${place.name}" to Wall opens? ${waiting} artist(s) who asked or kept it get a notification now.`)) return false;
    setBusy(true); setErr("");
    const { data, error } = await createClient().from("wish_places").update(patch).eq("id", place.id).select("*").single();
    setBusy(false);
    if (error || !data) { setErr(`That didn't save: ${error?.message || "try again"}`); return false; }
    setPlace({ ...(data as Place), photos: (data as Place).photos || [], tags: (data as Place).tags || [] });
    return true;
  }

  async function merge() {
    if (!place || !mergeInto) return;
    const into = others.find(o => o.id === mergeInto);
    if (!window.confirm(`Merge "${place.name}" into "${into?.name}"? Its asks and keeps move over, and this suggestion is deleted.`)) return;
    setBusy(true);
    const { error } = await createClient().rpc("admin_wish_merge", { p_from: place.id, p_into: mergeInto });
    setBusy(false);
    if (error) { setErr(`That didn't merge: ${error.message}`); return; }
    router.push(`/admin/places/${mergeInto}`);
  }

  const link = typeof window !== "undefined" && place ? `${window.location.origin}${pitchHref(place.id)}` : "";
  const max = Math.max(1, ...weeks);
  const mediums = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of works || []) { const k = (w.medium || "other").toLowerCase(); m.set(k, (m.get(k) || 0) + (Number(w.n) || 1)); }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [works]);
  const prices = (works || []).map(w => Number(w.price)).filter(v => v > 0);

  if (!place) return <AdminFrame><main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">{err ? <Alert tone="bad">{err}</Alert> : <p className="text-body-sm text-fg-3">Loading…</p>}</main></AdminFrame>;

  const sug = !isNew && suggestedOf(place);
  const asks = counts?.asks || 0, keeps = counts?.keeps || 0, seen = counts?.seen || 0;
  const finder = place.found_by ? names[place.found_by]?.name || "an artist" : null;

  return (
    <AdminFrame>
      <main className="mx-auto flex max-w-[1320px] flex-col gap-5 px-4 py-6 sm:px-6">
        <Link href="/admin/places" className="inline-flex items-center gap-1.5 self-start text-label font-semibold text-fg-2 hover:text-fg"><ArrowLeft size={14} aria-hidden /> Places to ask</Link>
        {err && <Alert tone="bad">{err}</Alert>}

        {isNew ? (
          <div className="max-w-[720px]">
            <Editor place={place} isNew me={me} people={{}} onSaved={p => router.replace(`/admin/places/${p.id}`)} onDeleted={() => router.push("/admin/places")} />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              <span className="relative block h-[180px] w-full shrink-0 overflow-hidden rounded-card lg:w-[260px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {place.photos[0] ? <img src={place.photos[0]} alt="" className="h-full w-full object-cover" /> : <WallArt seed={place.id} />}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-[44px] font-extrabold leading-[46px]">{place.name}</h1>
                  {sug ? <span className="rounded-pill border-hair border-dashed border-ink px-2.5 py-0.5 text-caption font-bold">New</span>
                    : !place.published ? <span className="rounded-pill bg-sunken px-2.5 py-0.5 text-caption font-bold text-fg-3">Hidden</span>
                    : <span className={cn("rounded-pill px-2.5 py-0.5 text-caption font-bold", place.status === "open" ? "bg-mango" : place.status === "talking" ? "bg-ink text-on-inverse" : "bg-sunken")}>{STEP[place.status]}</span>}
                </span>
                <span className="text-body text-fg-2">{[place.address || place.district, place.wall_m ? `wall ${place.wall_m} m` : null, place.hours].filter(Boolean).join(" · ") || "No address yet"}</span>
                <span className="text-body-sm font-semibold">{finder ? `Suggested by ${finder}` : "Added by you"} · {formatAgo(place.created_at, "en")}</span>
                <div className="flex flex-wrap gap-2 pt-1.5">
                  <Button variant="secondary" onClick={() => setEditing(e => !e)}><Pencil size={15} aria-hidden /> {editing ? "Close editing" : "Edit profile"}</Button>
                  {place.published && <>
                    <a href={`${pitchHref(place.id)}?print=1`} target="_blank" rel="noopener" className="am-press inline-flex h-10 items-center gap-1.5 rounded-control border-outline border-ink bg-surface px-4 text-label font-bold"><Printer size={15} aria-hidden /> Print the pitch card</a>
                    <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><Copy size={15} aria-hidden /> {copied ? "Copied" : "Copy pitch link"}</Button>
                    {place.status !== "open" && <Button variant="primary" disabled={busy} onClick={() => update({ status: "open" })}>Open a wall →</Button>}
                  </>}
                </div>
              </div>
              {place.published && (
                <div className="flex w-full flex-col gap-2 lg:w-[360px]">
                  <span className="text-caption font-bold uppercase tracking-wide text-fg-2">Step</span>
                  <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Step">
                    {(["asks", "talking", "open"] as WishStatus[]).map(s => (
                      <button key={s} type="button" role="radio" aria-checked={place.status === s} disabled={busy} onClick={() => update({ status: s })}
                        className={cn("h-10 rounded-control border-outline text-label font-bold", place.status === s ? (s === "open" ? "border-ink bg-mango" : "border-ink bg-ink text-on-inverse") : "border-line bg-surface hover:border-ink")}>
                        {STEP[s]}
                      </button>
                    ))}
                  </div>
                  <span className="text-caption text-fg-3">Wall opens tells the {asks} who asked and the {keeps} who kept it, first.</span>
                </div>
              )}
            </div>

            {sug && (
              <div className="flex flex-col gap-3 rounded-card bg-mango-soft p-4">
                <span className="flex items-center gap-2.5 text-body-sm font-semibold"><Star size={16} aria-hidden /> <b>Suggested by {finder}</b> · {formatAgo(place.created_at, "en")} · {asks ? `${asks} asked` : "no asks yet"}. Check the details, then put it up.</span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" disabled={busy} onClick={() => update({ published: true, reviewed: true })}>Make it live for artists</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>Edit first</Button>
                  <span className="flex items-center gap-1.5">
                    <select value={mergeInto} onChange={e => setMergeInto(e.target.value)} aria-label="Merge into" className="h-10 rounded-control border-outline border-ink bg-surface px-2 text-label font-bold">
                      <option value="">Merge with…</option>
                      {others.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {mergeInto && <Button variant="secondary" disabled={busy} onClick={merge}>Merge</Button>}
                  </span>
                  <Button variant="ghost" disabled={busy} onClick={() => update({ reviewed: true })}>Not now</Button>
                </div>
                <span className="text-caption text-fg-2">Going live credits {finder} as the scout on the place page (Found by).</span>
              </div>
            )}

            {editing && (
              <div className="max-w-[720px]">
                <Editor key={place.updated_at} place={place} isNew={false} me={me} counts={counts} people={names}
                  onSaved={p => { setPlace(p); setEditing(false); }} onDeleted={() => router.push("/admin/places")} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                { l: "Artists asked", v: asks, s: weeks.length ? `+${weeks[7] || 0} this week` : "" },
                { l: "Kept for later", v: keeps, s: "may ask later" },
                { l: "Works offered", v: counts?.works || 0, s: `from ${asks} artist${asks === 1 ? "" : "s"}` },
                { l: "Seen", v: seen, s: "artists in Places to ask" },
                { l: "Ask rate", v: seen ? `${Math.round((asks / seen) * 100)}%` : "–", s: "of artists who saw it" },
              ].map(x => (
                <div key={x.l} className="flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-4">
                  <span className="text-label font-bold text-fg-2">{x.l}</span>
                  <b className="font-display text-[44px] font-black leading-[46px] tabular-nums">{x.v}</b>
                  <span className="text-label font-semibold text-fg-2">{x.s}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              <section className="flex min-w-0 flex-1 flex-col gap-3.5 rounded-card border-hair border-line bg-surface p-5" aria-labelledby="works">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="works" className="font-display text-h3">Works offered</h2>
                  <span className="text-label font-semibold text-fg-2">most offered first · ×N = in how many asks</span>
                </div>
                {works === null ? <p className="text-body-sm text-fg-3">Loading…</p> : works.length === 0 ? <p className="text-body-sm text-fg-3">No works yet.</p> : (
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3.5">
                    {works.slice(0, showAll ? 120 : 15).map(w => (
                      <li key={w.artwork_id} className="flex flex-col gap-1.5">
                        <span className="relative grid aspect-square place-items-center rounded-control bg-sunken p-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {w.image ? <img src={w.image} alt={w.title} loading="lazy" className="max-h-full max-w-full object-contain" /> : null}
                          {w.n > 1 && <span className="absolute right-1.5 top-1.5 rounded-pill bg-ink px-2 text-caption font-bold text-on-inverse">×{w.n}</span>}
                        </span>
                        <b className="truncate text-body-sm">{w.title}</b>
                        <span className="text-caption text-fg-2">
                          {w.artist_username ? <Link href={`/${w.artist_username}`} target="_blank" className="hover:underline">{w.artist_name || `@${w.artist_username}`}</Link> : w.artist_name || "An artist"}
                          {w.width_cm && w.height_cm ? ` · ${Number(w.width_cm)}×${Number(w.height_cm)}` : ""}
                          <br /><b className="text-fg">{w.price ? formatKc(Number(w.price)) : w.sale_method === "loan" ? "Loan" : "No price"}</b>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {works && works.length > 15 && !showAll && <button type="button" onClick={() => setShowAll(true)} className="self-start text-label font-bold underline">See all {works.length}</button>}
                {works && works.length > 0 && (
                  <span className="text-label font-semibold text-fg-2">
                    {mediums.map(([m, c]) => `${m} ${c}`).join(" · ")}
                    {prices.length > 0 && ` · prices ${formatKc(Math.min(...prices))} – ${formatKc(Math.max(...prices))}`}
                  </span>
                )}
              </section>

              <div className="flex w-full flex-col gap-5 lg:w-[400px]">
                <section className="flex flex-col gap-3 rounded-card border-hair border-line bg-surface p-5" aria-labelledby="weeks">
                  <h2 id="weeks" className="font-display text-h3">Asks per week</h2>
                  <div className="flex h-40 items-end gap-2">
                    {weeks.map((v, i) => (
                      <span key={i} className="flex flex-1 flex-col items-center gap-1.5" title={`${v} ask${v === 1 ? "" : "s"}`}>
                        <span className="text-caption font-bold tabular-nums">{v || ""}</span>
                        <span className={cn("w-full rounded-t-[6px]", i === 7 ? "bg-mango" : "bg-ink")} style={{ height: `${Math.max(3, (v / max) * 120)}px` }} />
                        <span className="text-[11px] font-semibold text-fg-2">{i === 7 ? "now" : `${7 - i}w`}</span>
                      </span>
                    ))}
                  </div>
                </section>

                <section className="flex flex-col rounded-card border-hair border-line bg-surface p-5" aria-labelledby="people">
                  <div className="flex items-baseline justify-between pb-2">
                    <h2 id="people" className="font-display text-h3">Artists</h2>
                    <span className="text-label font-semibold text-fg-2">{asks} asked · {keeps} kept</span>
                  </div>
                  {people === null ? <p className="text-body-sm text-fg-3">Loading…</p> : people.length === 0 ? <p className="text-body-sm text-fg-3">Nobody yet.</p> : (
                    <ul className="flex max-h-[420px] flex-col overflow-y-auto">
                      {people.map(x => (
                        <li key={`${x.kind}-${x.id}`} className="flex items-center gap-3 border-t-hair border-line py-2.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sunken text-label font-extrabold">{x.name.slice(0, 1)}</span>
                          {x.username ? <Link href={`/${x.username}`} target="_blank" className="min-w-0 flex-1 truncate text-body-sm font-bold hover:underline">{x.name}</Link> : <b className="min-w-0 flex-1 truncate text-body-sm">{x.name}</b>}
                          <span className={cn("shrink-0 text-label font-semibold", x.kind === "keep" ? "text-fg" : "text-fg-2")}>{x.kind === "keep" ? "★ Kept" : `Asked · ${x.works} work${x.works === 1 ? "" : "s"}`}</span>
                          <span className="w-20 shrink-0 text-right text-caption text-fg-2">{formatAgo(x.at, "en")}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </AdminFrame>
  );
}
