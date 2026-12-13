"use client";
// Found by you: an artist adds a place they know (photo of the wall first).
// It waits for a check in Admin › Places, then goes up with their name on it.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Star } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";
import { insertOnce, newId } from "@/lib/once";
import { Alert, Button, Field, Input, cn } from "@/components/ui";
import { useMe } from "@/lib/me";
import { BackToPlaces } from "@/components/wish/Back";

export default function AddPlacePage() {
  const { t } = useT();
  const me = useMe();
  const router = useRouter();
  const id = useRef(newId());
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ preview: string; url: Promise<string | null> } | null>(null);
  const [name, setName] = useState("");
  const [where, setWhere] = useState("");
  const [wall, setWall] = useState(3);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);

  function pick(files: FileList | null) {
    const f = files?.[0];
    if (!f || !me) return;
    if (!isPicture(f)) { setErr(t("wish.photo_bad")); return; }
    setErr("");
    const sb = createClient();
    const url = prepareImage(f).then(img => {
      if (!uploadable(img)) { setErr(photoProblem(f)); return null; }
      const ext = img.name.split(".").pop() || "jpg";
      const path = `places/${me.id}/${id.current}.${ext}`;
      return sb.storage.from("avatars").upload(path, img, { upsert: true, contentType: img.type, cacheControl: IMAGE_CACHE_SECONDS })
        .then(({ error }) => (error ? null : sb.storage.from("avatars").getPublicUrl(path).data.publicUrl));
    }).catch(() => null);
    setPhoto({ preview: URL.createObjectURL(f), url });
  }

  async function save() {
    if (!me || busy) return;
    if (!name.trim()) { setErr(t("wish.name_needed")); return; }
    setBusy(true); setErr("");
    const url = photo ? await photo.url : null;
    const { error } = await insertOnce(createClient(), "wish_places", {
      id: id.current, name: name.trim().slice(0, 120), address: where.trim().slice(0, 200) || null,
      photos: url ? [url] : [], wall_m: wall, found_by: me.id, published: false, status: "asks",
    }, "id");
    setBusy(false);
    if (error) { setErr(error.hint === "rate_limited" ? error.message : t("common.try_again")); return; }
    setDone(true);
  }

  if (done) return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4 pb-16">
      <BackToPlaces />
      <div className="flex flex-col items-center gap-3 rounded-card border-outline border-ink bg-mango-soft p-8 text-center shadow-hard-1">
        <span className="grid h-14 w-14 animate-[am-pop_.5s_ease-out_backwards] place-items-center rounded-full border-outline border-ink bg-mango"><Star size={26} fill="currentColor" aria-hidden /></span>
        <b className="font-display text-h2">{name}</b>
        <span className="font-ui text-body font-semibold">{t("wish.added")}</span>
        <Button variant="primary" className="mt-2 h-12 px-6 text-body font-bold" onClick={() => router.push("/dashboard/places/asks")}>{t("wish.your_asks")}</Button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col gap-4 pb-16">
      <BackToPlaces />
      <h1 className="font-display text-h1 leading-none">{t("wish.add_title")}</h1>
      {err && <Alert tone="bad">{err}</Alert>}
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={e => pick(e.target.files)} />
      <button type="button" onClick={() => fileRef.current?.click()}
        className={cn("am-press relative block aspect-[16/10] w-full overflow-hidden rounded-card", photo ? "border-hair border-line" : "border-2 border-dashed border-line-strong bg-page")}>
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo.preview} alt="" className="h-full w-full object-cover" />
          : <span className="flex h-full flex-col items-center justify-center gap-2 font-ui text-body font-bold"><span className="grid h-14 w-14 place-items-center rounded-full border-outline border-ink bg-mango"><Camera size={24} aria-hidden /></span>{t("wish.f_photo")}</span>}
        {photo && <span className="absolute bottom-2.5 right-2.5 flex h-9 items-center gap-1.5 rounded-control border-outline border-ink bg-surface px-3 font-ui text-label font-bold"><Camera size={16} aria-hidden /> {t("wish.retake")}</span>}
      </button>
      <Field label={t("wish.f_name")}>{f => <Input {...f} value={name} onChange={e => setName(e.target.value)} maxLength={120} placeholder="Café Jedna" className="h-12 text-body" />}</Field>
      <Field label={t("wish.f_where")}>{f => <Input {...f} value={where} onChange={e => setWhere(e.target.value)} maxLength={200} placeholder="Veletržní 61, Praha 7" className="h-12 text-body" />}</Field>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="font-ui text-label font-semibold text-fg-2">{t("wish.f_wall")}</span>
          <b className="font-display text-[22px] font-extrabold tabular-nums">{wall >= 6 ? "6+ m" : `${wall} m`}</b>
        </div>
        <input type="range" min={1} max={6} step={0.5} value={wall} onChange={e => setWall(Number(e.target.value))} aria-label={t("wish.f_wall")} className="w-full accent-[var(--color-ink)]" />
      </div>
      <div className="flex items-center gap-3 rounded-card border-hair border-line bg-surface p-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-outline border-ink bg-mango-soft"><Star size={18} aria-hidden /></span>
        <span className="font-ui text-body-sm font-semibold">{t("wish.add_reward")}</span>
      </div>
      <Button variant="primary" className="h-12 w-full text-body font-bold" onClick={save} disabled={busy}>{busy ? t("common.one_moment") : t("wish.add_cta")}</Button>
    </div>
  );
}
