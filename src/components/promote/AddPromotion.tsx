"use client";
// "What did you do?": add something the artist did to show a work (a post,
// a market stall, a poster...). Every one gets its own link and QR, so the
// Promote page can tell what came of it. Nothing here writes or designs the
// post: the artist's work stays their own.
import { useEffect, useRef, useState } from "react";
import { Camera, Check, Copy, X } from "lucide-react";
import { Button, Input, Sheet, cn } from "@/components/ui";
import { QrCode } from "@/components/labels/QrCode";
import { createClient } from "@/lib/supabase/client";
import { prepareImage, IMAGE_CACHE_SECONDS } from "@/lib/image";
import { useT } from "@/lib/i18n";
import { useJourney } from "@/components/journey/JourneyProvider";
import { localDay } from "@/lib/dates";
import { PROMO_KINDS, type PromoKind, type Promotion, kindKey, promoQrUrl, promoUrl } from "@/lib/promote";

const PLACE_KINDS: PromoKind[] = ["popup", "exhibition", "poster", "other"];

export function AddPromotion({ open, onClose, work, onAdded }: {
  open: boolean; onClose: () => void;
  work: { id: string; user_id: string };
  onAdded: (p: Promotion) => void;
}) {
  const { t } = useT();
  const { toast } = useJourney();
  const [kind, setKind] = useState<(typeof PROMO_KINDS)[number]>("instagram");
  const [when, setWhen] = useState<"today" | "yesterday" | "pick">("today");
  const [day, setDay] = useState(localDay());
  const [place, setPlace] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Promotion | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setKind("instagram"); setWhen("today"); setDay(localDay()); setPlace(""); setPhoto(null); setPreview(null); setMade(null);
  }, [open]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const date = when === "today" ? localDay() : when === "yesterday" ? localDay(new Date(Date.now() - 864e5)) : day;
  const placeLabel = PLACE_KINDS.includes(kind) ? t("pr.add.where_place") : t("pr.add.where");

  async function save() {
    setBusy(true);
    const sb = createClient();
    let photo_url: string | null = null;
    if (photo) {
      try {
        const f = await prepareImage(photo);
        const path = `artworks/${work.user_id}/promo-${Date.now()}.${f.name.split(".").pop()}`;
        const { data } = await sb.storage.from("avatars").upload(path, f, { upsert: true, contentType: f.type, cacheControl: IMAGE_CACHE_SECONDS });
        if (data) photo_url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      } catch { /* save without the photo */ }
    }
    const { data, error } = await sb.from("promotions").insert({
      artwork_id: work.id, kind, happened_on: date, place: place.trim().slice(0, 120) || null, photo_url,
    }).select("id,code,artwork_id,kind,source,happened_on,ends_on,place,photo_url,created_at").single();
    setBusy(false);
    if (error || !data) { toast({ title: t("common.try_again") }); return; }
    setMade(data as Promotion);
    onAdded(data as Promotion);
  }

  const link = made ? promoUrl(made.code) : "";
  const copy = async () => { await navigator.clipboard?.writeText(link).catch(() => {}); toast({ title: t("aw.copied") }); };

  return (
    <Sheet open={open} onClose={onClose} height="full"
      title={made ? t("pr.add.done_title") : t("pr.add.title")}
      description={made ? t("pr.add.done_sub") : t("pr.add.sub")}
      footer={made
        ? <div className="flex gap-2.5">
            <Button variant="primary" className="am-press h-[52px] flex-1 shadow-hard-2" onClick={copy}><Copy size={18} aria-hidden /> {t("pr.add.copy")}</Button>
            <Button variant="secondary" className="am-press h-[52px]" onClick={onClose}>{t("pr.add.close")}</Button>
          </div>
        : <Button variant="primary" className="am-press h-[52px] w-full shadow-hard-2" disabled={busy} onClick={save}>{busy ? t("common.one_moment") : t("pr.add.save")}</Button>}>
      {made ? (
        <div className="flex flex-col items-center gap-4 py-2">
          <div className="w-52 rounded-card border-outline border-ink bg-surface p-3"><QrCode value={promoQrUrl(made.code)} className="h-auto w-full" /></div>
          <p className="break-all text-center font-ui text-body font-semibold text-fg">{link.replace(/^https?:\/\//, "")}</p>
          <p className="max-w-[300px] text-center font-ui text-body-sm text-fg-2">{t("pr.add.done_hint")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div role="radiogroup" aria-label={t("pr.add.title")} className="grid grid-cols-2 gap-2">
            {PROMO_KINDS.map(k => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                className={cn("am-press h-12 rounded-control px-3 text-left font-ui text-label font-bold",
                  kind === k ? "border-outline border-ink bg-mango text-on-mango shadow-hard-1" : "border-hair border-line bg-surface text-fg")}>
                {t(kindKey(k))}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-ui text-label font-bold text-fg">{t("pr.add.when")}</span>
            <div className="flex flex-wrap gap-2">
              {(["today", "yesterday", "pick"] as const).map(w => (
                <button key={w} type="button" aria-pressed={when === w} onClick={() => setWhen(w)}
                  className={cn("am-press h-10 rounded-pill px-4 font-ui text-label font-semibold",
                    when === w ? "bg-ink text-white" : "border-hair border-line bg-surface text-fg")}>
                  {t(`pr.add.${w}` as const)}
                </button>
              ))}
            </div>
            {when === "pick" && <Input type="date" value={day} max={localDay()} onChange={e => setDay(e.target.value)} className="h-12 text-[16px]" />}
          </div>

          <label className="flex flex-col gap-2">
            <span className="font-ui text-label font-bold text-fg">{placeLabel} <span className="font-normal text-fg-3">{t("pr.add.optional")}</span></span>
            <Input value={place} onChange={e => setPlace(e.target.value)} maxLength={120} placeholder={t(`pr.add.ph.${kind}` as const)} className="h-12 text-[16px]" />
          </label>

          <div>
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={e => {
              const f = e.target.files?.[0] || null; setPhoto(f); setPreview(f ? URL.createObjectURL(f) : null); e.target.value = "";
            }} />
            {preview ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="" className="h-14 w-14 rounded-control border-outline border-ink object-cover" />
                <span className="flex-1 font-ui text-body-sm text-fg"><Check size={16} aria-hidden className="mr-1 inline text-ok" />{t("pr.add.photo_ok")}</span>
                <button type="button" aria-label={t("ed.remove_photo")} onClick={() => { setPhoto(null); setPreview(null); }} className="am-press grid h-11 w-11 place-items-center rounded-pill text-fg-2"><X size={18} aria-hidden /></button>
              </div>
            ) : (
              <button type="button" onClick={() => file.current?.click()}
                className="am-press flex h-12 w-full items-center justify-center gap-2 rounded-control border border-dashed border-line-strong bg-page font-ui text-label font-semibold text-fg">
                <Camera size={18} aria-hidden /> {t("pr.add.photo")} <span className="font-normal text-fg-3">{t("pr.add.optional")}</span>
              </button>
            )}
          </div>

          <p className="rounded-control bg-mango-soft px-4 py-3 font-ui text-body-sm text-fg">{t("pr.add.link_hint")}</p>
        </div>
      )}
    </Sheet>
  );
}
