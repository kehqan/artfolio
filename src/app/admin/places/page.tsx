"use client";
// Admin › Places: the places artists can ask for a wall (Places to ask).
// Add and edit places, check places artists suggested, move each one along
// Artists ask → We talk → Wall opens, add the café's own words, and see who
// asked with which works. Turning a place to "Wall opens" tells every artist
// who asked, first.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Copy, ExternalLink, ImagePlus, Plus, Star, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input, Switch, Textarea, cn } from "@/components/ui";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";
import { formatAgo } from "@/lib/format";
import { WallArt } from "@/components/places/WallArt";
import { newId } from "@/lib/once";
import { pitchHref, type WishStatus } from "@/lib/wish";
import AdminFrame from "../AdminFrame";

type Place = {
  id: string; name: string; district: string | null; address: string | null; photos: string[]; wall_m: number | null;
  tags: string[]; hours: string | null; on_wall_now: string | null; website: string | null; cafe_note: string | null;
  status: WishStatus; published: boolean; found_by: string | null; venue_id: string | null; sort: number;
  admin_note: string | null; created_at: string; updated_at: string;
};
type Counts = { id: string; asks: number; skips: number; works: number; last_ask: string | null };
type Asker = { artist_id: string; artwork_ids: string[]; updated_at: string; name: string; username: string | null; pics: string[] };
type Filter = "all" | "live" | "suggested" | "hidden";

const STEP: Record<WishStatus, string> = { asks: "Artists ask", talking: "We talk", open: "Wall opens" };
const blank = (): Place => ({
  id: newId(), name: "", district: "Praha ", address: null, photos: [], wall_m: null, tags: [], hours: null, on_wall_now: null, website: null,
  cafe_note: null, status: "asks", published: false, found_by: null, venue_id: null, sort: 0, admin_note: null, created_at: "", updated_at: "",
});

export default function AdminPlacesPage() {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [counts, setCounts] = useState<Record<string, Counts>>({});
  const [people, setPeople] = useState<Record<string, { name: string; username: string | null }>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState<Place | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [err, setErr] = useState("");
  const [me, setMe] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    setMe(user?.id || null);
    const [{ data, error }, { data: c }] = await Promise.all([
      sb.from("wish_places").select("*").order("sort").order("created_at"),
      sb.rpc("admin_wish_places"),
    ]);
    if (error) { setErr("Places didn't load. Run database/migrations/20261213_wish_places.sql in Supabase first."); setPlaces([]); return; }
    const list = ((data || []) as Place[]).map(p => ({ ...p, photos: p.photos || [], tags: p.tags || [] }));
    setPlaces(list);
    setCounts(Object.fromEntries(((c || []) as Counts[]).map(x => [x.id, x])));
    const ids = Array.from(new Set(list.flatMap(p => [p.found_by, p.venue_id]).filter(Boolean))) as string[];
    if (ids.length) {
      const { data: ps } = await sb.from("profiles").select("id, full_name, username").in("id", ids);
      setPeople(Object.fromEntries(((ps || []) as { id: string; full_name: string | null; username: string | null }[]).map(p => [p.id, { name: p.full_name || p.username || "Someone", username: p.username }])));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => (places || []).filter(p =>
    filter === "all" ? true : filter === "live" ? p.published : filter === "suggested" ? !p.published && !!p.found_by : !p.published && !p.found_by), [places, filter]);
  const n = (f: Filter) => (places || []).filter(p => f === "all" ? true : f === "live" ? p.published : f === "suggested" ? !p.published && !!p.found_by : !p.published && !p.found_by).length;

  return (
    <AdminFrame>
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-h1 leading-tight">Places to ask</h1>
            <p className="pt-1 text-body text-fg-2">Places artists can ask for a wall, before they join. {n("suggested") > 0 && <b className="text-fg">{n("suggested")} suggested by artists, waiting for you.</b>}</p>
          </div>
          <Button variant="primary" onClick={() => { setSel(blank()); setIsNew(true); }}><Plus size={16} aria-hidden /> New place</Button>
        </div>
        {err && <div className="pt-4"><Alert tone="bad">{err}</Alert></div>}

        <div className="flex flex-wrap gap-2 pt-5" role="group" aria-label="Show">
          {(["all", "live", "suggested", "hidden"] as Filter[]).map(f => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f}
              className={cn("h-9 rounded-pill border-outline px-4 font-ui text-label font-bold", filter === f ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface")}>
              {{ all: "All", live: "Live", suggested: "Suggested", hidden: "Hidden" }[f]} · {n(f)}
            </button>
          ))}
        </div>

        <div className="grid gap-5 pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="overflow-hidden rounded-card border-outline border-line bg-surface">
            <table className="w-full text-left">
              <thead><tr className="border-b-outline border-ink text-caption font-bold uppercase tracking-wide text-fg-3">
                <th className="px-4 py-3">Place</th><th className="px-3 py-3">Step</th><th className="px-3 py-3 text-right">Asks</th><th className="hidden px-3 py-3 text-right sm:table-cell">Works</th><th className="hidden px-3 py-3 text-right sm:table-cell">Not for me</th><th className="px-4 py-3">Live</th>
              </tr></thead>
              <tbody>
                {(shown || []).map(p => {
                  const c = counts[p.id];
                  return (
                    <tr key={p.id} onClick={() => { setSel(p); setIsNew(false); }}
                      className={cn("cursor-pointer border-b-hair border-line text-body-sm hover:bg-sunken", sel?.id === p.id && "bg-mango-soft shadow-[inset_3px_0_0_var(--color-ink)]")}>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-3">
                          <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-chip">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {p.photos[0] ? <img src={p.photos[0]} alt="" className="h-full w-full object-cover" /> : <WallArt seed={p.id} />}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <b className="truncate font-semibold">{p.name}</b>
                            <span className="truncate text-caption text-fg-3">{[p.district, p.found_by ? `found by ${people[p.found_by]?.name || "an artist"}` : null].filter(Boolean).join(" · ")}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5"><span className={cn("whitespace-nowrap rounded-pill px-2 py-0.5 text-caption font-bold", p.status === "open" ? "bg-mango" : p.status === "talking" ? "bg-ink text-on-inverse" : "bg-sunken")}>{STEP[p.status]}</span></td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">{c?.asks ?? 0}</td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">{c?.works ?? 0}</td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums text-fg-3 sm:table-cell">{c?.skips ?? 0}</td>
                      <td className="px-4 py-2.5">{p.published ? <span className="font-bold">Live</span> : <span className="text-fg-3">{p.found_by ? "Suggested" : "Hidden"}</span>}</td>
                    </tr>
                  );
                })}
                {places && shown.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-body-sm text-fg-3">Nothing here.</td></tr>}
                {places === null && <tr><td colSpan={6} className="px-4 py-8 text-center text-body-sm text-fg-3">Loading…</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="lg:sticky lg:top-20 lg:self-start">
            {sel
              ? <Editor key={sel.id} place={sel} isNew={isNew} me={me} counts={counts[sel.id]} people={people}
                  onSaved={async p => { setSel(p); setIsNew(false); await load(); }}
                  onDeleted={async () => { setSel(null); await load(); }} />
              : <div className="grid h-64 place-items-center rounded-card border-2 border-dashed border-line-strong text-body-sm text-fg-3">Pick a place, or add a new one.</div>}
          </div>
        </div>
      </main>
    </AdminFrame>
  );
}

function Editor({ place, isNew, me, counts, people, onSaved, onDeleted }: {
  place: Place; isNew: boolean; me: string | null; counts?: Counts; people: Record<string, { name: string; username: string | null }>;
  onSaved: (p: Place) => void; onDeleted: () => void;
}) {
  const [p, setP] = useState<Place>(place);
  const [tags, setTags] = useState(place.tags.join(", "));
  const [venue, setVenue] = useState(place.venue_id ? people[place.venue_id]?.username || "" : "");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [askers, setAskers] = useState<Asker[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Place>(k: K, v: Place[K]) => { setP(x => ({ ...x, [k]: v })); setSaved(false); };

  useEffect(() => {
    if (isNew) { setAskers([]); return; }
    (async () => {
      const sb = createClient();
      const { data } = await sb.from("wish_asks").select("artist_id, artwork_ids, updated_at").eq("place_id", place.id).order("updated_at", { ascending: false });
      const rows = (data || []) as { artist_id: string; artwork_ids: string[]; updated_at: string }[];
      if (!rows.length) { setAskers([]); return; }
      const [{ data: ps }, { data: ws }] = await Promise.all([
        sb.from("profiles").select("id, full_name, username").in("id", rows.map(r => r.artist_id)),
        sb.from("artworks").select("id, images").in("id", rows.flatMap(r => r.artwork_ids).slice(0, 300)),
      ]);
      const pm = new Map(((ps || []) as { id: string; full_name: string | null; username: string | null }[]).map(x => [x.id, x]));
      const wm = new Map(((ws || []) as { id: string; images: string[] | null }[]).map(x => [x.id, x.images?.[0] || ""]));
      setAskers(rows.map(r => ({ ...r, name: pm.get(r.artist_id)?.full_name || pm.get(r.artist_id)?.username || "An artist", username: pm.get(r.artist_id)?.username || null, pics: r.artwork_ids.map(id => wm.get(id) || "").filter(Boolean) })));
    })();
  }, [place.id, isNew]);

  async function addPhotos(files: FileList | null) {
    if (!files || !me) return;
    const list = Array.from(files).filter(isPicture).slice(0, 8 - p.photos.length);
    if (!list.length) { setErr("Pick a JPG, PNG, WebP or iPhone photo."); return; }
    setErr(""); setUploading(u => u + list.length);
    const sb = createClient();
    for (const f of list) {
      try {
        const img = await prepareImage(f);
        if (!uploadable(img)) { setErr(photoProblem(f)); continue; }
        const ext = img.name.split(".").pop() || "jpg";
        const path = `places/${me}/${p.id}-${Date.now()}.${ext}`;
        const { error } = await sb.storage.from("avatars").upload(path, img, { upsert: true, contentType: img.type, cacheControl: IMAGE_CACHE_SECONDS });
        if (error) { setErr("A photo didn't upload. Try again."); continue; }
        const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
        setP(x => ({ ...x, photos: [...x.photos, url].slice(0, 8) })); setSaved(false);
      } catch { setErr("A photo didn't upload. Try again."); }
      finally { setUploading(u => u - 1); }
    }
  }
  const move = (i: number, d: -1 | 1) => setP(x => { const a = [...x.photos]; const j = i + d; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, photos: a }; });

  async function save(extra: Partial<Place> = {}) {
    const next = { ...p, ...extra };
    if (!next.name.trim()) { setErr("Give the place a name."); return; }
    if (next.status === "open" && place.status !== "open" && next.published && (counts?.asks || 0) > 0
        && !window.confirm(`Turn "${next.name}" to Wall opens? ${counts?.asks} artist(s) who asked get a notification now.`)) return;
    setBusy(true); setErr("");
    const sb = createClient();
    let venue_id: string | null = null;
    const handle = venue.trim().replace(/^@/, "");
    if (handle) {
      const { data: v } = await sb.from("profiles").select("id").eq("username", handle).maybeSingle();
      if (!v) { setBusy(false); setErr(`No account with the username @${handle}.`); return; }
      venue_id = (v as { id: string }).id;
    }
    const num = (x: unknown) => { const v = Number(String(x ?? "").replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : null; };
    const row = {
      id: next.id, name: next.name.trim(), district: next.district?.trim() || null, address: next.address?.trim() || null,
      photos: next.photos, wall_m: num(next.wall_m), tags: tags.split(",").map(s => s.trim()).filter(Boolean).slice(0, 8),
      hours: next.hours?.trim() || null, on_wall_now: next.on_wall_now?.trim() || null, website: next.website?.trim() || null,
      cafe_note: next.cafe_note?.trim() || null, status: next.status, published: next.published, venue_id,
      sort: Number(next.sort) || 0, admin_note: next.admin_note?.trim() || null,
    };
    const { data, error } = isNew
      ? await sb.from("wish_places").insert(row).select("*").single()
      : await sb.from("wish_places").update(row).eq("id", next.id).select("*").single();
    setBusy(false);
    if (error || !data) { setErr(error?.message?.includes("website") ? "The website must start with https://" : `That didn't save: ${error?.message || "try again"}`); return; }
    setSaved(true);
    onSaved({ ...(data as Place), photos: (data as Place).photos || [], tags: (data as Place).tags || [] });
  }

  async function remove() {
    if (!window.confirm(`Delete "${p.name}" for good? Its asks go too.`)) return;
    setBusy(true);
    const { error } = await createClient().from("wish_places").delete().eq("id", p.id);
    setBusy(false);
    if (error) { setErr("That didn't delete. Try again."); return; }
    onDeleted();
  }

  const link = typeof window !== "undefined" ? `${window.location.origin}${pitchHref(p.id)}` : pitchHref(p.id);
  const suggested = !p.published && !!p.found_by;

  return (
    <div className="flex flex-col gap-4 rounded-card border-outline border-ink bg-surface p-5 shadow-hard-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-display text-h2 leading-tight">{isNew ? "New place" : p.name || "Untitled"}</h2>
          {!isNew && <p className="text-caption text-fg-3">Changed {formatAgo(place.updated_at, "en")}{p.found_by ? ` · found by ${people[p.found_by]?.name || "an artist"}` : ""}</p>}
        </div>
        {!isNew && p.published && (
          <span className="flex shrink-0 gap-1.5">
            <button type="button" title="Copy the café page link" onClick={() => navigator.clipboard?.writeText(link)} className="grid h-9 w-9 place-items-center rounded-control border-outline border-line hover:border-ink"><Copy size={15} aria-hidden /><span className="sr-only">Copy café page link</span></button>
            <Link href={pitchHref(p.id)} target="_blank" title="Open the café page" className="grid h-9 w-9 place-items-center rounded-control border-outline border-line hover:border-ink"><ExternalLink size={15} aria-hidden /><span className="sr-only">Open café page</span></Link>
          </span>
        )}
      </div>

      {suggested && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-card bg-mango-soft p-3.5">
          <Star size={16} aria-hidden />
          <span className="flex-1 text-body-sm font-semibold">Suggested by {people[p.found_by!]?.name || "an artist"}. Check the details, then put it up.</span>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => save({ published: true })}>Approve and put up</Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={remove}>Decline</Button>
        </div>
      )}
      {err && <Alert tone="bad">{err}</Alert>}

      {/* Photos: the first is the cover. */}
      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold">Photos <span className="font-normal text-fg-3">· first is the cover · up to 8</span></span>
        <div className="flex flex-wrap gap-2">
          {p.photos.map((src, i) => (
            <span key={src} className="group relative h-24 w-32 overflow-hidden rounded-chip border-hair border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-x-1 bottom-1 flex justify-between">
                <span className="flex gap-1">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="grid h-6 w-6 place-items-center rounded-full bg-surface disabled:opacity-30" aria-label="Move left"><ArrowUp size={12} className="-rotate-90" aria-hidden /></button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === p.photos.length - 1} className="grid h-6 w-6 place-items-center rounded-full bg-surface disabled:opacity-30" aria-label="Move right"><ArrowDown size={12} className="-rotate-90" aria-hidden /></button>
                </span>
                <button type="button" onClick={() => set("photos", p.photos.filter(x => x !== src))} className="grid h-6 w-6 place-items-center rounded-full bg-surface" aria-label="Remove photo"><X size={12} aria-hidden /></button>
              </span>
              {i === 0 && <span className="absolute left-1 top-1 rounded-pill bg-ink px-1.5 text-caption font-bold text-on-inverse">Cover</span>}
            </span>
          ))}
          {p.photos.length < 8 && (
            <button type="button" onClick={() => fileRef.current?.click()} className="grid h-24 w-32 place-items-center rounded-chip border-2 border-dashed border-line-strong text-label font-bold text-fg-2 hover:border-ink">
              <span className="flex flex-col items-center gap-1"><ImagePlus size={18} aria-hidden />{uploading ? "Uploading…" : "Add photos"}</span>
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple className="sr-only" onChange={e => { addPhotos(e.target.files); e.target.value = ""; }} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">{f => <Input {...f} value={p.name} onChange={e => set("name", e.target.value)} maxLength={120} />}</Field>
        <Field label="District" hint="Like Praha 7">{f => <Input {...f} value={p.district || ""} onChange={e => set("district", e.target.value)} maxLength={60} />}</Field>
        <Field label="Address" className="sm:col-span-2">{f => <Input {...f} value={p.address || ""} onChange={e => set("address", e.target.value)} maxLength={200} />}</Field>
        <Field label="Wall, metres" hint="The longest free wall, roughly">{f => <Input {...f} inputMode="decimal" value={p.wall_m ?? ""} onChange={e => set("wall_m", e.target.value as unknown as number)} />}</Field>
        <Field label="Hours" hint="Like 8–22">{f => <Input {...f} value={p.hours || ""} onChange={e => set("hours", e.target.value)} maxLength={80} />}</Field>
        <Field label="Tags" hint="Comma between: Coffee, Big windows" className="sm:col-span-2">{f => <Input {...f} value={tags} onChange={e => { setTags(e.target.value); setSaved(false); }} />}</Field>
        <Field label="On the wall now" hint="What hangs there today">{f => <Input {...f} value={p.on_wall_now || ""} onChange={e => set("on_wall_now", e.target.value)} maxLength={120} />}</Field>
        <Field label="Website or Instagram">{f => <Input {...f} value={p.website || ""} onChange={e => set("website", e.target.value)} placeholder="https://" />}</Field>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold">Step</span>
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Step">
          {(["asks", "talking", "open"] as WishStatus[]).map(s => (
            <button key={s} type="button" role="radio" aria-checked={p.status === s} onClick={() => set("status", s)}
              className={cn("h-11 rounded-control border-outline text-label font-bold", p.status === s ? (s === "open" ? "border-ink bg-mango" : "border-ink bg-ink text-on-inverse") : "border-line bg-surface hover:border-ink")}>
              {STEP[s]}
            </button>
          ))}
        </div>
        {p.status === "open" && <p className="text-caption text-fg-3">Everyone who asked gets a notification when you save. Link the café&rsquo;s account below so artists can send offers.</p>}
      </div>

      <Field label="The café's own words" hint="Shown on the place page. Only what they really said, like “Big, colourful work. Our long wall is free in spring.”">
        {f => <Textarea {...f} rows={2} maxLength={280} value={p.cafe_note || ""} onChange={e => set("cafe_note", e.target.value)} />}
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Café's Artomango account" hint="Their username, once they join">{f => <Input {...f} value={venue} onChange={e => { setVenue(e.target.value); setSaved(false); }} placeholder="@username" />}</Field>
        <Field label="Order" hint="Lower comes first in the deck">{f => <Input {...f} inputMode="numeric" value={p.sort} onChange={e => set("sort", Number(e.target.value) || 0)} />}</Field>
      </div>
      <Field label="Private note" hint="Only admins see this: who you talked to, when to call back">
        {f => <Textarea {...f} rows={2} maxLength={1000} value={p.admin_note || ""} onChange={e => set("admin_note", e.target.value)} />}
      </Field>

      <div className="flex items-center justify-between gap-3 rounded-card bg-sunken p-3.5">
        <span className="flex flex-col">
          <b className="text-body-sm">Live for artists</b>
          <span className="text-caption text-fg-3">Off: nobody sees it. On: it joins the deck.</span>
        </span>
        <Switch checked={p.published} onChange={v => set("published", v)} label="Live for artists" />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button variant="primary" disabled={busy || uploading > 0} onClick={() => save()}>{busy ? "Saving…" : isNew ? "Add place" : "Save"}</Button>
        {saved && <span className="text-label font-semibold text-fg-2">Saved</span>}
        {!isNew && <Button variant="ghost" className="ml-auto text-bad" disabled={busy} onClick={remove}><Trash2 size={15} aria-hidden /> Delete</Button>}
      </div>

      {!isNew && (
        <section className="flex flex-col gap-2.5 border-t-hair border-line pt-4">
          <h3 className="font-display text-h3">Who asked <span className="text-fg-3">{counts?.asks ?? 0}</span></h3>
          {askers === null ? <p className="text-body-sm text-fg-3">Loading…</p> : askers.length === 0 ? <p className="text-body-sm text-fg-3">Nobody yet.</p> : (
            <ul className="flex flex-col gap-2">
              {askers.map(a => (
                <li key={a.artist_id} className="flex items-center gap-3 rounded-chip border-hair border-line p-2.5">
                  <span className="flex min-w-0 flex-1 flex-col">
                    {a.username ? <Link href={`/${a.username}`} target="_blank" className="truncate text-body-sm font-bold hover:underline">{a.name}</Link> : <b className="truncate text-body-sm">{a.name}</b>}
                    <span className="text-caption text-fg-3">{formatAgo(a.updated_at, "en")} · {a.artwork_ids.length} work{a.artwork_ids.length === 1 ? "" : "s"}</span>
                  </span>
                  <span className="flex gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a.pics.slice(0, 5).map((src, i) => <img key={i} src={src} alt="" className="h-10 w-8 rounded-[3px] object-cover" />)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
