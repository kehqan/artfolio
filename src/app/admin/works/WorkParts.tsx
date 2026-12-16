"use client";
// The admin's work tile and work sheet, shared by Works and a person's page.
// Hide = only the artist (and people in a deal with it) still see it.
import { useEffect, useState } from "react";
import Link from "next/link";
import { EyeOff, ExternalLink, ImageOff, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Sheet, Textarea, cn } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { formatPrice, STAGE_MAP, toStageKey } from "@/lib/artwork-stage";
import { type AdminWork, SQL_FILE, isHidden, isOnlyMe, isSold, setHidden } from "@/lib/admin";

export function WorkTile({ w, artist, onOpen }: { w: AdminWork; artist?: string; onOpen: () => void }) {
  const img = w.images?.[0];
  return (
    <button type="button" onClick={onOpen} className="am-press group flex min-w-0 flex-col overflow-hidden rounded-card border-hair border-line bg-surface text-left hover:border-ink">
      <span className="relative block aspect-[4/5] w-full overflow-hidden bg-sunken">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img ? <img src={img} alt="" loading="lazy" className={cn("h-full w-full object-cover", (isHidden(w) || isOnlyMe(w)) && "opacity-40")} />
          : <span className="grid h-full w-full place-items-center text-fg-3"><ImageOff size={22} aria-hidden /></span>}
        {isHidden(w) && <span className="absolute left-2 top-2 rounded-pill border-hair border-ink bg-mango px-2 py-0.5 text-caption font-bold">Hidden by you</span>}
        {!isHidden(w) && isOnlyMe(w) && <span className="absolute left-2 top-2 flex items-center gap-1 rounded-pill bg-surface px-2 py-0.5 text-caption font-bold"><EyeOff size={12} aria-hidden /> Only me</span>}
        {isSold(w) && <span className="absolute right-2 top-2 rounded-pill bg-ink px-2 py-0.5 text-caption font-bold text-on-inverse">Sold</span>}
      </span>
      <span className="flex min-w-0 flex-col px-3 py-2">
        <b className="truncate text-body-sm font-semibold">{w.title || "Untitled"}</b>
        <span className="truncate text-caption text-fg-3">{artist ? `${artist} · ` : ""}{formatDate(w.created_at, "en")}</span>
      </span>
    </button>
  );
}

export function WorkSheet({ w, artist, canHide, onClose, onChanged }: {
  w: AdminWork | null;
  artist?: { id: string; name: string } | null;
  canHide: boolean;
  onClose: () => void;
  /** After a change: the new work, or null when it was deleted. */
  onChanged: (id: string, next: AdminWork | null) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [del, setDel] = useState(false);
  const [typed, setTyped] = useState("");
  useEffect(() => { setNote(""); setErr(""); setDel(false); setTyped(""); }, [w?.id]);

  if (!w) return <Sheet open={false} onClose={onClose} />;
  const hidden = isHidden(w);

  async function toggle() {
    if (!w) return;
    setBusy(true); setErr("");
    const { error } = await setHidden(createClient(), [w.id], !hidden, note);
    setBusy(false);
    if (error) { setErr(error.code === "42703" ? `Run ${SQL_FILE} in Supabase first.` : "That didn't save. Try again."); return; }
    onChanged(w.id, { ...w, hidden_by_admin: hidden ? null : new Date().toISOString(), hidden_note: hidden ? null : note.trim() || null });
  }
  async function remove() {
    if (!w) return;
    setBusy(true); setErr("");
    const { error } = await createClient().from("artworks").delete().eq("id", w.id);
    setBusy(false);
    if (error) { setErr("It couldn't be deleted. It may be part of a signed agreement: hide it instead."); return; }
    onChanged(w.id, null);
  }

  const stage = STAGE_MAP[toStageKey(w.status)];
  const facts = [
    ["Status", isOnlyMe(w) ? `${stage.label} · Only me` : stage.label],
    ["Price", formatPrice(w.price, w.currency) || "—"],
    ["Medium", w.medium || "—"],
    ["Added", formatDate(w.created_at, "en")],
  ];

  return (
    <Sheet open onClose={onClose} title={w.title || "Untitled"}
      description={artist ? <>by <Link href={`/admin/people/${artist.id}`} className="font-semibold text-fg underline">{artist.name}</Link></> : undefined}
      footer={del ? (
        <>
          <Button variant="ghost" onClick={() => setDel(false)}>Cancel</Button>
          <Button variant="danger" disabled={busy || typed.trim().toLowerCase() !== "delete"} onClick={remove}>Delete for good</Button>
        </>
      ) : (
        <>
          <Button variant="ghost" className="mr-auto text-bad" onClick={() => setDel(true)}><Trash2 size={15} aria-hidden /> Delete</Button>
          <a href={`/artwork/${w.id}`} target="_blank" rel="noopener" className="am-press inline-flex h-11 items-center gap-1.5 rounded-pill px-4 text-label font-semibold text-fg underline">Public page <ExternalLink size={13} aria-hidden /></a>
          <Button variant={hidden ? "primary" : "secondary"} disabled={busy || !canHide} onClick={toggle}>{hidden ? "Show it again" : "Hide it"}</Button>
        </>
      )}>
      <div className="flex flex-col gap-4">
        {err && <Alert tone="bad">{err}</Alert>}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
          <div className="overflow-hidden rounded-card border-hair border-line bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {w.images?.[0] ? <img src={w.images[0]} alt="" className="h-full max-h-[320px] w-full object-contain" /> : <div className="grid aspect-[4/5] place-items-center text-fg-3"><ImageOff aria-hidden /></div>}
          </div>
          <dl className="flex flex-col">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b-hair border-line py-2 text-body-sm last:border-b-0">
                <dt className="text-fg-2">{k}</dt><dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {del ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-label font-semibold">Deleting removes the work, its photos&rsquo; page and its labels. Type <b>delete</b> to go on.</span>
            <input value={typed} onChange={e => setTyped(e.target.value)} className="h-11 rounded-control border-outline border-ink bg-surface px-3 text-body" aria-label="Type delete" />
          </label>
        ) : hidden ? (
          <div className="rounded-control border-outline border-ink bg-mango-soft p-3 text-body-sm">
            <b>Hidden by you {w.hidden_by_admin ? formatDate(w.hidden_by_admin, "en") : ""}.</b> Only the artist sees it, with this note:
            <span className="block pt-1 text-fg-2">{w.hidden_note || "“Only Artomango can show it again. Write to us if you think this is a mistake.”"}</span>
          </div>
        ) : canHide ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-label font-semibold">Note for the artist <span className="font-normal text-fg-3">(optional, shown on their work)</span></span>
            <Textarea rows={2} maxLength={600} value={note} onChange={e => setNote(e.target.value)} placeholder="Hidden after a copyright report. Reply to our email to talk about it." />
          </label>
        ) : (
          <Alert tone="info">Hiding a work needs <code>{SQL_FILE}</code> run in Supabase.</Alert>
        )}
      </div>
    </Sheet>
  );
}
