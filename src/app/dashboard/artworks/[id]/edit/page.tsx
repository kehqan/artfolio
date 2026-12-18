"use client";
// Edit a work (AR-WORK edit), in the app's own way of doing things: no long
// form and no "Save changes" at the bottom of a scroll. The work's photos sit
// on top; under them, one short list of what there is to say about it. Tap a
// line, a sheet opens with just that, Save, done: it is saved right away and
// the line shows the new value. Same pattern as Your site and You.
import { type KindFields, editionLine, isObject, workSize } from "@/lib/art-kind";
import { formatSize } from "@/lib/format";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  BookText, Brush, CalendarDays, Banknote, FileDigit, Frame, Hash, ImagePlus, Layers, Lock, Ruler, Shield, Store, Tag, Type, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loadPrivate, savePrivate } from "@/lib/artwork-private";
import { Button, Input, ListSection, Row, RowIcon, Sheet, Skeleton, Textarea, cn } from "@/components/ui";
import { ART_TYPES, MAX_IMAGES, WALL_TERMS, type ArtType } from "../../_form/parts";
import { formatPrice, STAGES, toStageKey } from "@/lib/artwork-stage";
import { IMAGE_CACHE_SECONDS, prepareImage } from "@/lib/image";
import { useJourney } from "@/components/journey/JourneyProvider";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

type Work = {
  id: string; user_id: string; title: string | null; art_type: ArtType | null; medium: string | null; year: number | null;
  description: string | null; width_cm: number | null; height_cm: number | null; depth_cm: number | null; framed: boolean | null;
  price: number | null; currency: string | null; status: string | null; sale_method: string | null; wall_terms: string | null;
  edition_number: number | null; edition_total: number | null; edition_code: string | null;
  file_format: string | null; resolution: string | null; images: string[] | null;
  location_name: string | null;
} & KindFields;
// Columns from database/migrations/20261221_art_kinds.sql: saved without them until it has run.
const NEW_COLS = ["weight_kg", "diameter_cm", "set_of", "print_signed", "edition_open", "edition_ap", "series"];
type Private = { notes: string | null; digital_file_url: string | null; materials_cost: number | null; time_spent: number | null };
type Pane = null | "title" | "kind" | "medium" | "year" | "size" | "story" | "price" | "status" | "wall" | "edition" | "file" | "where" | "private";

const CURRENCIES = ["CZK", "EUR", "USD"];
const PANES: Pane[] = ["title", "kind", "medium", "year", "size", "story", "price", "status", "wall", "edition", "file", "where", "private"];
const STATUS_KEYS = [...STAGES.map(s => s.key), "archived"];
const num = (v: string) => (v.trim() === "" || isNaN(Number(v.replace(",", "."))) ? null : Number(v.replace(",", ".")));
const str = (v: number | null | undefined) => (v == null ? "" : String(v));

export default function EditArtworkPage() {
  const { id } = useParams<{ id: string }>();
  const { t, locale } = useT();
  const { toast } = useJourney();
  const [w, setW] = useState<Work | null>(null);
  const [pv, setPv] = useState<Private>({ notes: null, digital_file_url: null, materials_cost: null, time_spent: null });
  const [missing, setMissing] = useState(false);
  const [pane, setPane] = useState<Pane>(null);
  const [uploading, setUploading] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const photos = useRef<HTMLElement>(null);
  const [glowPhotos, setGlowPhotos] = useState(false);
  // Opened from a Works checklist line (?pane=size&from=works): that line's
  // sheet is already up; after Save, back to Works.
  const deep = useRef<{ pane: Pane | "photos"; back: boolean } | null>(null);
  const saved = useRef(false);

  useEffect(() => {
    if (!id) return;
    const sb = createClient();
    sb.from("artworks").select("*").eq("id", id).single().then(async ({ data }) => {
      if (!data) { setMissing(true); return; }
      setW(data as Work);
      const q = new URLSearchParams(window.location.search);
      const want = q.get("pane") as Pane | "photos" | null;
      if (want) {
        deep.current = { pane: want, back: q.get("from") === "works" };
        if (want === "photos") {
          setTimeout(() => { photos.current?.scrollIntoView({ behavior: "smooth", block: "center" }); setGlowPhotos(true); setTimeout(() => setGlowPhotos(false), 1600); }, 300);
        } else if (PANES.includes(want)) setPane(want);
      }
      const p = await loadPrivate(sb, data.id, data);
      setPv({ notes: p.notes ?? null, digital_file_url: p.digital_file_url ?? null, materials_cost: p.materials_cost ?? null, time_spent: p.time_spent ?? null });
    });
  }, [id]);

  /** Save part of the work now; the line updates at once. */
  async function save(patch: Partial<Work>) {
    if (!w) return false;
    const before = w;
    setW({ ...w, ...patch });
    let { error } = await createClient().from("artworks").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", w.id);
    if (error && NEW_COLS.some(c => (error!.message || "").includes(c))) {
      const old = Object.fromEntries(Object.entries(patch).filter(([k]) => !NEW_COLS.includes(k)));
      ({ error } = await createClient().from("artworks").update({ ...old, updated_at: new Date().toISOString() }).eq("id", w.id));
    }
    if (error) { setW(before); toast({ title: t("common.try_again"), tone: "plain" }); return false; }
    saved.current = true;
    return true;
  }
  async function savePv(patch: Partial<Private>) {
    if (!w) return false;
    const next = { ...pv, ...patch };
    setPv(next);
    await savePrivate(createClient(), w.id, w.user_id, next);
    return true;
  }

  // Photos: added ones upload at once; tap one to make it the cover.
  async function addPhotos(files: FileList | null) {
    if (!w || !files?.length) return;
    const sb = createClient();
    const list = Array.from(files).slice(0, MAX_IMAGES - (w.images?.length || 0));
    setUploading(list.length);
    const urls: string[] = [];
    for (let i = 0; i < list.length; i++) {
      try {
        const f = await prepareImage(list[i]);
        const path = `artworks/${w.user_id}/${Date.now()}-${i}.${f.name.split(".").pop()}`;
        const { data } = await sb.storage.from("avatars").upload(path, f, { upsert: true, contentType: f.type, cacheControl: IMAGE_CACHE_SECONDS });
        if (data) urls.push(sb.storage.from("avatars").getPublicUrl(path).data.publicUrl);
      } catch { /* skip that one */ }
      setUploading(list.length - i - 1);
    }
    setUploading(0);
    if (urls.length) await save({ images: [...(w.images || []), ...urls] });
  }
  const images = w?.images?.filter(Boolean) || [];
  const removePhoto = (src: string) => save({ images: images.filter(x => x !== src) });
  const makeCover = (src: string) => save({ images: [src, ...images.filter(x => x !== src)] });

  const kind = ART_TYPES.find(k => k.key === (w?.art_type || "physical")) || ART_TYPES[0];
  const size = w?.width_cm && w?.height_cm ? `${workSize(w, locale)}${w.framed ? ` · ${t("ed.framed")}` : ""}` : null;
  const price = w ? (w.sale_method === "not_for_sale" ? t("ed.nfs") : w.sale_method === "price_on_request" ? t("ed.on_request") : formatPrice(w.price, w.currency || "CZK")) : null;
  const status = w ? (w.status === "archived" ? t("ed.st.archived") : t(`ed.st.${toStageKey(w.status)}` as MessageKey)) : "";
  const wall = w?.wall_terms ? WALL_TERMS.find(x => x.key === w.wall_terms)?.key : null;

  if (missing) return <p className="font-ui text-body text-fg-2">{t("common.load_failed")}</p>;
  if (!w) return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5" aria-busy="true">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-28 w-full rounded-card" />
      <Skeleton className="h-72 w-full rounded-card" />
    </div>
  );

  /** Closing a sheet. The one Works opened, once saved, goes back to Works. */
  function close() {
    setPane(null);
    const d = deep.current;
    if (d && d.back && pane === d.pane && saved.current) { deep.current = null; router.back(); }
    else if (d && pane === d.pane) deep.current = null;
  }

  const icon = (I: typeof Type) => <RowIcon><I size={18} aria-hidden /></RowIcon>;
  const empty = (k: MessageKey) => <span className="text-fg-3">{t(k)}</span>;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1 pt-2">
        <p className="font-ui text-label font-semibold text-fg-3">{t("ed.eyebrow")}</p>
        <h1 className="font-display text-display leading-none text-fg [overflow-wrap:anywhere]">{w.title || t("works.untitled")}</h1>
      </header>

      {/* Photos */}
      <section ref={photos} aria-label={t("ed.photos")} className={cn("flex flex-col gap-2 rounded-card transition-shadow duration-500", glowPhotos && "shadow-[0_0_0_4px_var(--color-mango)]")}>
        <div className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
          {images.map((src, i) => (
            <div key={src} className="relative h-28 w-24 shrink-0 snap-start overflow-hidden border-outline border-ink bg-sunken">
              <button type="button" onClick={() => i > 0 && makeCover(src)} aria-label={i === 0 ? t("ed.cover") : t("ed.make_cover")} className="block h-full w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
              </button>
              {i === 0 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-chip bg-mango px-1.5 py-0.5 font-ui text-caption font-bold text-on-mango">{t("ed.cover")}</span>}
              <button type="button" onClick={() => removePhoto(src)} aria-label={t("ed.remove_photo")}
                className="am-press absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-pill border border-line bg-white text-fg shadow-sm"><X size={14} aria-hidden /></button>
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <button type="button" onClick={() => file.current?.click()} disabled={uploading > 0}
              className="am-press grid h-28 w-24 shrink-0 snap-start place-items-center rounded-control border-outline border-dashed border-line-strong bg-surface text-fg-2">
              <span className="flex flex-col items-center gap-1 font-ui text-caption font-semibold">
                <ImagePlus size={22} aria-hidden /> {uploading ? t("ed.uploading", { n: uploading }) : t("ed.add_photo")}
              </span>
            </button>
          )}
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { addPhotos(e.target.files); e.target.value = ""; }} />
        </div>
        {images.length > 1 && <p className="font-ui text-caption text-fg-3">{t("ed.photos_hint")}</p>}
      </section>

      <ListSection>
        <Row lead={icon(Type)} title={t("ed.title")} sub={w.title || empty("ed.add")} onClick={() => setPane("title")} />
        <Row lead={icon(Layers)} title={t("ed.kind")} sub={t(`ed.kind.${kind.key}` as MessageKey)} onClick={() => setPane("kind")} />
        <Row lead={icon(Brush)} title={t("ed.medium")} sub={w.medium || empty("ed.add")} onClick={() => setPane("medium")} />
        <Row lead={icon(CalendarDays)} title={t("ed.year")} sub={w.year ? String(w.year) : empty("ed.add")} onClick={() => setPane("year")} />
        {kind.key !== "digital" && <Row lead={icon(Ruler)} title={t("ed.size")} sub={size || empty("ed.size_need")} onClick={() => setPane("size")} />}
        <Row lead={icon(BookText)} title={t("ed.story")} sub={w.description ? <span className="line-clamp-2">{w.description}</span> : empty("ed.story_add")} onClick={() => setPane("story")} />
        {kind.key === "print" && <Row lead={icon(Hash)} title={t("ed.edition")} sub={editionLine(w, locale) || empty("ed.add")} onClick={() => setPane("edition")} />}
        {(kind.key === "digital" || kind.key === "mixed") && <Row lead={icon(FileDigit)} title={t("ed.file")} sub={[w.file_format, w.resolution].filter(Boolean).join(" · ") || empty("ed.add")} onClick={() => setPane("file")} />}
      </ListSection>

      <ListSection>
        <Row lead={<RowIcon tone="mango"><Banknote size={18} aria-hidden /></RowIcon>} title={t("ed.price")} sub={price || empty("ed.price_add")} onClick={() => setPane("price")} />
        <Row lead={icon(Tag)} title={t("ed.status")} sub={status} onClick={() => setPane("status")} />
        <Row lead={icon(Store)} title={t("ed.wall")} sub={wall ? t(`ed.wall.${wall}` as MessageKey) : t("ed.wall_off")} onClick={() => setPane("wall")} />
        <Row lead={icon(Frame)} title={t("ed.where")} sub={w.location_name || empty("ed.where_add")} onClick={() => setPane("where")} />
      </ListSection>

      <ListSection>
        <Row lead={icon(Lock)} title={t("ed.private")} sub={pv.notes ? <span className="line-clamp-1">{pv.notes}</span> : t("ed.private_sub")} onClick={() => setPane("private")} />
        <Row lead={icon(Shield)} title={t("ed.passport")} sub={t("ed.passport_sub")} href={`/dashboard/artworks/${w.id}/passport`} />
      </ListSection>

      {/* ── One sheet per line ── */}
      <TextSheet open={pane === "title"} onClose={close} title={t("ed.title")} value={w.title || ""} placeholder={t("ed.title_ph")} max={200}
        onSave={v => save({ title: v.trim() || "Untitled" })} />
      <TextSheet open={pane === "medium"} onClose={close} title={t("ed.medium")} value={w.medium || ""} placeholder={t("add.m_oil_canvas")} max={120}
        chips={[t("add.m_oil_canvas"), t("add.m_acrylic"), t("add.m_watercolour"), t("add.m_ink"), t("add.m_print"), t("add.m_photo"), t("add.m_ceramics"), t("add.m_sculpture")]} onSave={v => save({ medium: v.trim() || null })} />
      <TextSheet open={pane === "year"} onClose={close} title={t("ed.year")} value={str(w.year)} placeholder={String(new Date().getFullYear())} numeric
        chips={[String(new Date().getFullYear()), String(new Date().getFullYear() - 1)]} onSave={v => save({ year: num(v) })} />
      <TextSheet open={pane === "story"} onClose={close} title={t("ed.story")} hint={t("ed.story_hint")} value={w.description || ""} placeholder={t("ed.story_ph")} long max={4000}
        onSave={v => save({ description: v.trim() || null })} />
      <TextSheet open={pane === "where"} onClose={close} title={t("ed.where")} hint={t("ed.where_hint")} value={w.location_name || ""} placeholder={t("ed.where_ph")} max={200}
        onSave={v => save({ location_name: v.trim() || null })} />

      <ChoiceSheet open={pane === "kind"} onClose={close} title={t("ed.kind")} value={kind.key}
        options={ART_TYPES.map(k => ({ key: k.key, label: t(`ed.kind.${k.key}` as MessageKey) }))}
        onPick={k => save({ art_type: k as ArtType })} />
      <ChoiceSheet open={pane === "status"} onClose={close} title={t("ed.status")} hint={t("ed.status_hint")} value={w.status === "archived" ? "archived" : toStageKey(w.status)}
        options={STATUS_KEYS.map(k => ({ key: k, label: t(`ed.st.${k}` as MessageKey) }))}
        onPick={k => save({ status: k })} />
      <ChoiceSheet open={pane === "wall"} onClose={close} title={t("ed.wall")} hint={t("ed.wall_hint")} value={w.wall_terms || ""}
        options={[...WALL_TERMS.map(x => ({ key: x.key, label: t(`ed.wall.${x.key}` as MessageKey) })), { key: "", label: t("ed.wall_off") }]}
        onPick={k => save({ wall_terms: k || null })} />

      <SizeSheet open={pane === "size"} onClose={close} w={w} onSave={p => save(p)} />
      <PriceSheet open={pane === "price"} onClose={close} w={w} onSave={p => save(p)} />
      <EditionSheet open={pane === "edition"} onClose={close} w={w} onSave={p => save(p)} />
      <FileSheet open={pane === "file"} onClose={close} w={w} pv={pv} onSave={(p, q) => Promise.all([save(p), savePv(q)]).then(r => r.every(Boolean))} />
      <PrivateSheet open={pane === "private"} onClose={close} pv={pv} onSave={q => savePv(q)} />
    </div>
  );
}

// ── Sheets ────────────────────────────────────────────────────────────

function useSaver(onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<boolean | void> | boolean | void) => {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok !== false) onClose();
  };
  return { busy, run };
}

function SaveButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useT();
  return <Button variant="primary" className="am-press h-12 w-full sm:w-auto" disabled={busy} onClick={onClick}>{busy ? t("common.one_moment") : t("sell.save")}</Button>;
}

function Label({ children }: { children: ReactNode }) {
  return <span className="font-ui text-label font-semibold text-fg-2">{children}</span>;
}

function Chips({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(o => (
        <button key={o} type="button" aria-pressed={value === o} onClick={() => onPick(o)}
          className={cn("am-press h-10 rounded-pill border-outline px-4 font-ui text-label font-bold",
            value === o ? "border-ink bg-ink text-on-inverse" : "border-line-strong bg-surface text-fg-2")}>{o}</button>
      ))}
    </div>
  );
}

function TextSheet({ open, onClose, title, hint, value, placeholder, max, long, numeric, chips, onSave }: {
  open: boolean; onClose: () => void; title: string; hint?: string; value: string; placeholder?: string; max?: number;
  long?: boolean; numeric?: boolean; chips?: string[]; onSave: (v: string) => Promise<boolean | void>;
}) {
  const [v, setV] = useState(value);
  useEffect(() => { if (open) setV(value); }, [open, value]);
  const { busy, run } = useSaver(onClose);
  const go = () => run(() => onSave(v));
  return (
    <Sheet open={open} onClose={onClose} title={title} description={hint} footer={<SaveButton busy={busy} onClick={go} />}>
      <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); go(); }}>
        {long
          ? <Textarea value={v} rows={6} maxLength={max} placeholder={placeholder} aria-label={title} onChange={e => setV(e.target.value)} className="text-[16px]" />
          : <Input value={v} maxLength={max} placeholder={placeholder} aria-label={title} enterKeyHint="done"
              inputMode={numeric ? "numeric" : undefined} onChange={e => setV(numeric ? e.target.value.replace(/\D/g, "").slice(0, 4) : e.target.value)} className="h-12 text-[16px]" />}
        {chips && <Chips options={chips} value={v} onPick={setV} />}
      </form>
    </Sheet>
  );
}

function ChoiceSheet({ open, onClose, title, hint, value, options, onPick }: {
  open: boolean; onClose: () => void; title: string; hint?: string; value: string;
  options: { key: string; label: string }[]; onPick: (k: string) => Promise<boolean | void>;
}) {
  // One tap picks and closes: nothing to type, so nothing to save.
  return (
    <Sheet open={open} onClose={onClose} title={title} description={hint}>
      <ul className="flex flex-col gap-2" role="radiogroup" aria-label={title}>
        {options.map(o => (
          <li key={o.key || "none"}>
            <button type="button" role="radio" aria-checked={value === o.key} onClick={async () => { if (value !== o.key) await onPick(o.key); onClose(); }}
              className={cn("am-press flex h-14 w-full items-center justify-between rounded-control border-outline px-4 text-left font-ui text-body font-semibold",
                value === o.key ? "border-ink bg-mango-soft text-fg shadow-hard-1" : "border-line bg-surface text-fg-2")}>
              {o.label}
              <span aria-hidden className={cn("h-5 w-5 rounded-pill border-outline", value === o.key ? "border-ink bg-ink" : "border-line-strong")} />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function Cm({ label, value, onChange, unit = "cm" }: { label: string; value: string; onChange: (v: string) => void; unit?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <span className="relative">
        <Input inputMode="decimal" enterKeyHint="next" value={value} onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ""))} className="h-12 pr-10 text-[16px]" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-label text-fg-3">{unit}</span>
      </span>
    </label>
  );
}

function SizeSheet({ open, onClose, w, onSave }: { open: boolean; onClose: () => void; w: Work; onSave: (p: Partial<Work>) => Promise<boolean> }) {
  const { t } = useT();
  const [f, setF] = useState({ wd: "", h: "", d: "", framed: false, round: false, kg: "", set: "" });
  useEffect(() => {
    if (open) setF({ wd: str(w.diameter_cm ?? w.width_cm), h: str(w.height_cm), d: str(w.depth_cm), framed: !!w.framed, round: !!w.diameter_cm, kg: str(w.weight_kg), set: str(w.set_of) });
  }, [open, w]);
  const { busy, run } = useSaver(onClose);
  // Objects stand on a shelf: round or angular, a weight, a set (lib/art-kind).
  const obj = isObject(w) || f.round;
  const go = () => run(() => onSave(obj
    ? { width_cm: num(f.wd), height_cm: num(f.h), depth_cm: f.round ? num(f.wd) : num(f.d), diameter_cm: f.round ? num(f.wd) : null,
        weight_kg: num(f.kg), set_of: (num(f.set) ?? 0) > 1 ? num(f.set) : null }
    : { width_cm: num(f.wd), height_cm: num(f.h), depth_cm: num(f.d), framed: f.framed }));
  return (
    <Sheet open={open} onClose={onClose} title={t("ed.size")} description={t("ed.size_hint")}
      footer={<SaveButton busy={busy} onClick={go} />}>
      <div className="flex flex-col gap-4">
        {obj && <Chips options={[t("add.shape_box"), t("add.shape_round")]} value={f.round ? t("add.shape_round") : t("add.shape_box")} onPick={v => setF(x => ({ ...x, round: v === t("add.shape_round") }))} />}
        <div className="grid grid-cols-2 gap-3">
          <Cm label={f.round ? t("add.diameter") : t("ed.width")} value={f.wd} onChange={v => setF(x => ({ ...x, wd: v }))} />
          <Cm label={t("ed.height")} value={f.h} onChange={v => setF(x => ({ ...x, h: v }))} />
        </div>
        {!f.round && (
          <div className="grid grid-cols-2 gap-3">
            <Cm label={t("ed.depth")} value={f.d} onChange={v => setF(x => ({ ...x, d: v }))} />
          </div>
        )}
        {obj ? (
          <div className="grid grid-cols-2 gap-3">
            <Cm label={t("add.weight")} unit="kg" value={f.kg} onChange={v => setF(x => ({ ...x, kg: v }))} />
            <Cm label={t("add.set_of")} unit={t("add.pcs")} value={f.set} onChange={v => setF(x => ({ ...x, set: v.replace(/\D/g, "") }))} />
          </div>
        ) : (
          <Chips options={[t("ed.framed"), t("ed.unframed")]} value={f.framed ? t("ed.framed") : t("ed.unframed")} onPick={v => setF(x => ({ ...x, framed: v === t("ed.framed") }))} />
        )}
      </div>
    </Sheet>
  );
}

function PriceSheet({ open, onClose, w, onSave }: { open: boolean; onClose: () => void; w: Work; onSave: (p: Partial<Work>) => Promise<boolean> }) {
  const { t } = useT();
  const [p, setP] = useState(""); const [cur, setCur] = useState("CZK"); const [mode, setMode] = useState<"price" | "request" | "nfs">("price");
  useEffect(() => {
    if (!open) return;
    setP(str(w.price)); setCur((w.currency || "CZK").toUpperCase());
    setMode(w.sale_method === "not_for_sale" ? "nfs" : w.sale_method === "price_on_request" ? "request" : "price");
  }, [open, w]);
  const { busy, run } = useSaver(onClose);
  const modes = useMemo(() => [["price", t("ed.price_set")], ["request", t("ed.on_request")], ["nfs", t("ed.nfs")]] as const, [t]);
  const go = () => run(() => onSave({
    price: mode === "price" ? num(p.replace(/\s/g, "")) : w.price, currency: cur,
    sale_method: mode === "nfs" ? "not_for_sale" : mode === "request" ? "price_on_request" : (w.sale_method === "not_for_sale" || w.sale_method === "price_on_request" ? null : w.sale_method),
  }));
  return (
    <Sheet open={open} onClose={onClose} title={t("ed.price")} footer={<SaveButton busy={busy} onClick={go} />}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("ed.price")}>
          {modes.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
              className={cn("am-press h-10 rounded-pill border-outline px-4 font-ui text-label font-bold", mode === k ? "border-ink bg-ink text-on-inverse" : "border-line-strong bg-surface text-fg-2")}>{label}</button>
          ))}
        </div>
        {mode === "price" && (
          <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); go(); }}>
            <span className="relative">
              <Input inputMode="decimal" enterKeyHint="done" value={p} placeholder="12 500" aria-label={t("ed.price")}
                onChange={e => setP(e.target.value.replace(/[^\d\s.,]/g, ""))} className="h-14 pr-14 font-display text-h2" />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-ui text-label font-semibold text-fg-3">{cur === "CZK" ? "Kč" : cur}</span>
            </span>
            <Chips options={CURRENCIES} value={cur} onPick={setCur} />
          </form>
        )}
        {mode === "request" && <p className="font-ui text-body-sm text-fg-2">{t("ed.on_request_sub")}</p>}
        {mode === "nfs" && <p className="font-ui text-body-sm text-fg-2">{t("ed.nfs_sub")}</p>}
      </div>
    </Sheet>
  );
}

function EditionSheet({ open, onClose, w, onSave }: { open: boolean; onClose: () => void; w: Work; onSave: (p: Partial<Work>) => Promise<boolean> }) {
  const { t } = useT();
  // How printmakers sell: a numbered or open edition, signed, artist's proofs.
  // editions_sold counts what's gone (20261216_editions.sql).
  type K = "numbered" | "open" | "unique";
  const [k, setK] = useState<K>("numbered");
  const [of, setOf] = useState(""); const [ap, setAp] = useState(""); const [signed, setSigned] = useState(true);
  useEffect(() => {
    if (!open) return;
    setK(w.edition_open ? "open" : (w.edition_total ?? 0) > 1 ? "numbered" : w.edition_total === 1 ? "unique" : "numbered");
    setOf(str(w.edition_total)); setAp(str(w.edition_ap)); setSigned(w.print_signed ?? true);
  }, [open, w]);
  const { busy, run } = useSaver(onClose);
  const labels: Record<K, string> = { numbered: t("add.ed_numbered"), open: t("add.ed_open"), unique: t("add.ed_unique") };
  const go = () => run(() => onSave(
    k === "unique" ? { edition_total: 1, edition_open: false, edition_ap: null, print_signed: signed }
      : k === "open" ? { edition_total: null, edition_open: true, edition_ap: num(ap), print_signed: signed }
        : { edition_total: num(of), edition_open: false, edition_ap: num(ap), print_signed: signed }));
  return (
    <Sheet open={open} onClose={onClose} title={t("ed.edition")} footer={<SaveButton busy={busy} onClick={go} />}>
      <div className="flex flex-col gap-4">
        <Chips options={Object.values(labels)} value={labels[k]} onPick={v => setK((Object.keys(labels) as K[]).find(x => labels[x] === v) || "numbered")} />
        {k !== "unique" && (
          <div className="grid grid-cols-2 gap-3">
            {k === "numbered" && <label className="flex flex-col gap-1.5"><Label>{t("add.ed_copies")}</Label><Input inputMode="numeric" value={of} onChange={e => setOf(e.target.value.replace(/\D/g, ""))} className="h-12 text-[16px]" /></label>}
            <label className="flex flex-col gap-1.5"><Label>{t("add.ed_ap")}</Label><Input inputMode="numeric" value={ap} onChange={e => setAp(e.target.value.replace(/\D/g, ""))} className="h-12 text-[16px]" /></label>
          </div>
        )}
        <Chips options={[t("add.ed_signed"), t("ed.unsigned")]} value={signed ? t("add.ed_signed") : t("ed.unsigned")} onPick={v => setSigned(v === t("add.ed_signed"))} />
        {(w.editions_sold ?? 0) > 0 && <p className="font-ui text-body-sm text-fg-2">{t("ed.sold_so_far", { n: w.editions_sold! })}</p>}
      </div>
    </Sheet>
  );
}

function FileSheet({ open, onClose, w, pv, onSave }: {
  open: boolean; onClose: () => void; w: Work; pv: Private; onSave: (p: Partial<Work>, q: Partial<Private>) => Promise<boolean>;
}) {
  const { t } = useT();
  const [f, setF] = useState({ format: "", res: "", url: "" });
  useEffect(() => { if (open) setF({ format: w.file_format || "", res: w.resolution || "", url: pv.digital_file_url || "" }); }, [open, w, pv]);
  const { busy, run } = useSaver(onClose);
  return (
    <Sheet open={open} onClose={onClose} title={t("ed.file")}
      footer={<SaveButton busy={busy} onClick={() => run(() => onSave({ file_format: f.format || null, resolution: f.res.trim() || null }, { digital_file_url: f.url.trim() || null }))} />}>
      <div className="flex flex-col gap-4">
        <Chips options={["PNG", "JPG", "TIFF", "MP4", "PDF", "GLB"]} value={f.format} onPick={v => setF(x => ({ ...x, format: v }))} />
        <label className="flex flex-col gap-1.5"><Label>{t("ed.resolution")}</Label><Input value={f.res} placeholder="4000 × 3000 px" onChange={e => setF(x => ({ ...x, res: e.target.value }))} className="h-12 text-[16px]" /></label>
        <label className="flex flex-col gap-1.5"><Label>{t("ed.file_link")}</Label><Input type="url" inputMode="url" value={f.url} placeholder="https://drive.google.com/…" onChange={e => setF(x => ({ ...x, url: e.target.value }))} className="h-12 text-[16px]" /></label>
      </div>
    </Sheet>
  );
}

function PrivateSheet({ open, onClose, pv, onSave }: { open: boolean; onClose: () => void; pv: Private; onSave: (q: Partial<Private>) => Promise<boolean> }) {
  const { t } = useT();
  const [f, setF] = useState({ notes: "", cost: "", time: "" });
  useEffect(() => { if (open) setF({ notes: pv.notes || "", cost: str(pv.materials_cost), time: str(pv.time_spent) }); }, [open, pv]);
  const { busy, run } = useSaver(onClose);
  return (
    <Sheet open={open} onClose={onClose} title={t("ed.private")} description={t("ed.private_sub")}
      footer={<SaveButton busy={busy} onClick={() => run(() => onSave({ notes: f.notes.trim() || null, materials_cost: num(f.cost), time_spent: num(f.time) }))} />}>
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5"><Label>{t("ed.notes")}</Label><Textarea rows={3} value={f.notes} placeholder={t("ed.notes_ph")} onChange={e => setF(x => ({ ...x, notes: e.target.value }))} className="text-[16px]" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5"><Label>{t("ed.cost")}</Label><Input inputMode="decimal" value={f.cost} onChange={e => setF(x => ({ ...x, cost: e.target.value.replace(/[^\d.,]/g, "") }))} className="h-12 text-[16px]" /></label>
          <label className="flex flex-col gap-1.5"><Label>{t("ed.hours")}</Label><Input inputMode="decimal" value={f.time} onChange={e => setF(x => ({ ...x, time: e.target.value.replace(/[^\d.,]/g, "") }))} className="h-12 text-[16px]" /></label>
        </div>
      </div>
    </Sheet>
  );
}
