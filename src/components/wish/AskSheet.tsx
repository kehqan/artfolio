"use client";
// Ask with works (Kasra 2026-12-13): pick which works you'd hang there.
// The works from your last ask come ticked. The first tile adds a new work
// right here (photo, title, size, price optional); it lands ticked.
import { useEffect, useRef, useState } from "react";
import { Camera, Check, Heart, ImageIcon, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, Field, Input, Sheet, Textarea, cn } from "@/components/ui";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";
import { insertOnce, newId } from "@/lib/once";
import { useT } from "@/lib/i18n";
import { lastAskWorks, saveAsk, type WishPlace } from "@/lib/wish";
import { Offered, PlacePic } from "./Wish";

type Work = { id: string; title: string; images: string[] | null; status?: string | null };
const MAX = 12;

export function AskSheet({ place, userId, open, onClose, onAsked }: {
  place: WishPlace | null; userId: string | null; open: boolean; onClose: () => void;
  onAsked: (placeId: string, works: string[], pics: string[]) => void;
}) {
  const { t, tn } = useT();
  const [works, setWorks] = useState<Work[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [fromLast, setFromLast] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [mode, setMode] = useState<"pick" | "new">("pick");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");

  // New work
  const [photo, setPhoto] = useState<{ preview: string; url: Promise<string | null> } | null>(null);
  const [title, setTitle] = useState("");
  const [w, setW] = useState("");
  const [h, setH] = useState("");
  const [price, setPrice] = useState("");
  const newWorkId = useRef(newId());
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !place || !userId) return;
    setMode("pick"); setErr(""); setFresh(null); setNote("");
    const sb = createClient();
    (async () => {
      const [{ data }, last] = await Promise.all([
        sb.from("artworks").select("id, title, images, status").eq("user_id", userId).order("created_at", { ascending: false }).limit(60),
        place.my_works.length ? Promise.resolve(place.my_works) : lastAskWorks(sb, userId),
      ]);
      const list = ((data || []) as Work[]).filter(x => (x.status || "").toLowerCase() !== "sold");
      setWorks(list);
      const ids = new Set(list.map(x => x.id));
      setPicked(last.filter(id => ids.has(id)).slice(0, MAX));
      setFromLast(!place.my_works.length && last.some(id => ids.has(id)));
    })();
  }, [open, place, userId]);

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length >= MAX ? p : [...p, id]));

  function pickPhoto(files: FileList | null) {
    const f = files?.[0];
    if (!f || !userId) return;
    if (!isPicture(f)) { setErr(t("wish.photo_bad")); return; }
    setErr("");
    const sb = createClient();
    const url = prepareImage(f).then(img => {
      if (!uploadable(img)) { setErr(photoProblem(f)); return null; }
      const ext = img.name.split(".").pop() || "jpg";
      const path = `artworks/${userId}/${newWorkId.current}.${ext}`;
      return sb.storage.from("avatars").upload(path, img, { upsert: true, contentType: img.type, cacheControl: IMAGE_CACHE_SECONDS })
        .then(({ error }) => (error ? null : sb.storage.from("avatars").getPublicUrl(path).data.publicUrl));
    }).catch(() => null);
    setPhoto({ preview: URL.createObjectURL(f), url });
  }

  async function addWork() {
    if (!userId || busy) return;
    if (!photo) { setErr(t("wish.photo_needed")); return; }
    setBusy(true); setErr("");
    const url = await photo.url;
    if (!url) { setBusy(false); setErr(t("common.try_again")); return; }
    const num = (s: string) => { const n = Number(s.replace(",", ".").replace(/\s/g, "")); return s.trim() && Number.isFinite(n) && n > 0 ? n : null; };
    const p = num(price);
    const { data, error } = await insertOnce<Work>(createClient(), "artworks", {
      id: newWorkId.current, user_id: userId, title: title.trim() || t("add.untitled"), images: [url],
      art_type: "physical", authentication_status: "original", currency: "CZK",
      width_cm: num(w), height_cm: num(h), wall_terms: "either",
      ...(p != null ? { price: p, status: "available", sale_method: "direct" } : { status: "complete" }),
    }, "id, title, images, status");
    setBusy(false);
    if (error || !data) { setErr(error?.hint === "rate_limited" ? error.message : t("common.try_again")); return; }
    // It lands right here, ticked.
    setWorks(l => [data, ...(l || [])]);
    setPicked(pk => [data.id, ...pk].slice(0, MAX));
    setFresh(data.id);
    setFromLast(false);
    setPhoto(null); setTitle(""); setW(""); setH(""); setPrice("");
    newWorkId.current = newId();
    setMode("pick");
  }

  async function ask() {
    if (!place || !userId || busy) return;
    setBusy(true); setErr("");
    const { error } = await saveAsk(createClient(), place.id, userId, picked, note);
    setBusy(false);
    if (error) { setErr(error.message?.includes("rate") ? error.message : t("common.try_again")); return; }
    const pics = picked.map(id => works?.find(x => x.id === id)?.images?.[0]).filter(Boolean) as string[];
    onAsked(place.id, picked, pics);
  }

  if (!place) return null;
  return (
    <Sheet open={open} onClose={onClose} height="full"
      title={mode === "new" ? t("wish.new_work") : (
        <span className="flex items-center gap-3">
          <PlacePic place={place} className="h-11 w-11 shrink-0 rounded-control" />
          <span className="flex flex-col">
            <span className="font-ui text-label font-semibold text-fg-2">{t("wish.ask_with", { name: place.name })}</span>
            <span>{t("wish.which")}</span>
          </span>
        </span>
      )}
      footer={mode === "new" ? (
        <div className="flex w-full flex-col gap-2">
          <Button variant="primary" className="h-12 w-full text-body font-bold" onClick={addWork} disabled={busy}>{busy ? t("common.one_moment") : t("wish.add_select")}</Button>
          <Button variant="ghost" className="w-full" onClick={() => setMode("pick")}>{t("common.back")}</Button>
        </div>
      ) : (
        <Button variant="primary" className="h-12 w-full flex-1 text-body font-bold" onClick={ask} disabled={busy || works === null}>
          <Heart size={18} fill="currentColor" aria-hidden />
          {picked.length ? tn("wish.ask_with_n", picked.length) : t("wish.ask_no_work")}
        </Button>
      )}>
      {err && <Alert tone="bad">{err}</Alert>}
      {mode === "pick" ? (
        <div className="flex flex-col gap-3 pb-2">
          {place.offer && <Offered offer={place.offer} />}
          {fresh ? (
            <span className="self-start rounded-pill border-outline border-ink bg-mango-soft px-2.5 py-1 font-ui text-caption font-bold">{t("wish.just_added")}</span>
          ) : fromLast && picked.length > 0 ? (
            <span className="flex items-center gap-1.5 font-ui text-label font-semibold text-fg-2"><Check size={15} aria-hidden /> {t("wish.same_last")}</span>
          ) : null}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => { setErr(""); setMode("new"); }}
              className="am-press flex aspect-[4/5] flex-col items-center justify-center gap-1.5 rounded-card border-2 border-dashed border-line-strong bg-page">
              <span className="grid h-10 w-10 place-items-center rounded-full border-outline border-ink bg-mango"><Plus size={22} strokeWidth={2.4} aria-hidden /></span>
              <span className="font-ui text-label font-bold">{t("wish.new_work")}</span>
            </button>
            {works === null ? [0, 1, 2, 3, 4].map(i => <span key={i} className="aspect-[4/5] animate-pulse rounded-card bg-sunken" />)
              : works.map(x => {
                const on = picked.includes(x.id);
                return (
                  <button key={x.id} type="button" onClick={() => toggle(x.id)} aria-pressed={on} aria-label={x.title}
                    className={cn("am-press relative block aspect-[4/5] overflow-hidden rounded-card border-outline p-0.5 transition-[opacity,transform]",
                      on ? "border-ink" : "border-transparent opacity-60", x.id === fresh && "animate-[am-land_.5s_ease-out_backwards] shadow-hard-1")}>
                    <span className="block h-full w-full overflow-hidden bg-sunken">
                      {x.images?.[0]
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={x.images[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                        : <span className="grid h-full w-full place-items-center text-fg-3"><ImageIcon size={18} aria-hidden /></span>}
                    </span>
                    {on && <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full border-outline border-ink bg-mango"><Check size={14} strokeWidth={3} aria-hidden /></span>}
                  </button>
                );
              })}
          </div>
          {/* A line for the café (round 2 testers: "the ask goes out with no words"). */}
          <Field label={t("wish.note_f")} hint={t("wish.note_hint")}>{f => (
            <Textarea {...f} value={note} onChange={e => setNote(e.target.value.slice(0, 300))} rows={3} maxLength={300} placeholder={t("wish.note_ph")} />
          )}</Field>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={e => pickPhoto(e.target.files)} />
          <button type="button" onClick={() => fileRef.current?.click()}
            className={cn("am-press relative block aspect-[4/3] w-full overflow-hidden rounded-card", photo ? "border-hair border-line" : "border-2 border-dashed border-line-strong bg-page")}>
            {photo
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={photo.preview} alt="" className="h-full w-full object-cover" />
              : <span className="flex h-full flex-col items-center justify-center gap-2 font-ui text-body font-bold"><span className="grid h-14 w-14 place-items-center rounded-full border-outline border-ink bg-mango"><Camera size={24} aria-hidden /></span>{t("wish.photo_pick")}</span>}
            {photo && <span className="absolute bottom-2.5 right-2.5 flex h-9 items-center gap-1.5 rounded-control border-outline border-ink bg-surface px-3 font-ui text-label font-bold"><Camera size={16} aria-hidden /> {t("wish.retake")}</span>}
          </button>
          <Field label={t("wish.title_f")}>{f => <Input {...f} value={title} onChange={e => setTitle(e.target.value)} maxLength={120} className="h-12 text-body" />}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("wish.size_f")}>{f => (
              <span className="flex items-center gap-1.5">
                <Input {...f} inputMode="decimal" value={w} onChange={e => setW(e.target.value)} placeholder="60" aria-label={t("common.width")} className="h-12 text-body" />
                <span className="text-fg-3">×</span>
                <Input inputMode="decimal" value={h} onChange={e => setH(e.target.value)} placeholder="80" aria-label={t("common.height")} className="h-12 text-body" />
              </span>
            )}</Field>
            <Field label={t("wish.price_f")}>{f => <Input {...f} inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder={t("wish.price_later")} className="h-12 text-body" />}</Field>
          </div>
          <p className="text-center font-ui text-label font-semibold text-fg-2">{t("wish.later")}</p>
        </div>
      )}
    </Sheet>
  );
}
