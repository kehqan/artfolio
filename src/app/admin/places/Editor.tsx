"use client";
// Admin › Places: the form for one place (name, photos, wall, step, the
// café's own words, the café's account once they join, live or not).
import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Copy, ExternalLink, ImagePlus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input, Switch, Textarea, cn } from "@/components/ui";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";
import { formatAgo } from "@/lib/format";
import { newId } from "@/lib/once";
import { pitchHref, type WishStatus } from "@/lib/wish";

export type Place = {
  id: string; name: string; district: string | null; address: string | null; photos: string[]; wall_m: number | null;
  tags: string[]; hours: string | null; on_wall_now: string | null; website: string | null; cafe_note: string | null;
  status: WishStatus; published: boolean; found_by: string | null; venue_id: string | null; sort: number;
  admin_note: string | null; created_at: string; updated_at: string;
  /** An admin looked at this suggestion (Not now keeps it hidden). */
  reviewed?: boolean;
};
export type Counts = { id: string; asks: number; skips: number; works: number; last_ask: string | null; keeps?: number; seen?: number };
export type Asker = { artist_id: string; artwork_ids: string[]; updated_at: string; name: string; username: string | null; pics: string[] };

/** Suggested by an artist and not looked at yet. */
export const suggestedOf = (p: Place) => !p.published && !!p.found_by && !p.reviewed;

export const STEP: Record<WishStatus, string> = { asks: "Artists ask", talking: "We talk", open: "Wall opens" };
export const blank = (): Place => ({
  id: newId(), name: "", district: "Praha ", address: null, photos: [], wall_m: null, tags: [], hours: null, on_wall_now: null, website: null,
  cafe_note: null, status: "asks", published: false, found_by: null, venue_id: null, sort: 0, admin_note: null, created_at: "", updated_at: "",
});

export function Editor({ place, isNew, me, counts, people, onSaved, onDeleted }: {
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
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Place>(k: K, v: Place[K]) => { setP(x => ({ ...x, [k]: v })); setSaved(false); };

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

    </div>
  );
}
