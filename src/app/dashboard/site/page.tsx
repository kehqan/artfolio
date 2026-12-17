"use client";
// "Your site": pick the look of your public page from a few presets and
// see it live. Changes show in the preview right away and go public when
// you save.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Check, CircleDollarSign, ExternalLink, ImagePlus, LayoutGrid, Monitor, Palette, PanelTop, Plus, Rows3, Smartphone, Trash2, UserRound, X, Languages } from "lucide-react";
import { useT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";
import { useJourney } from "@/components/journey/JourneyProvider";
import { Alert, Button, ButtonLink, Field, Input, ListSection, NeverEmpty, Row, RowIcon, Segmented, Sheet, Skeleton, Switch, Textarea, cn } from "@/components/ui";
import { secKey } from "@/components/site/Site";
import type { MessageKey } from "@/i18n/en";
import { IMAGE_CACHE_SECONDS, imageExt, prepareImage, isPicture } from "@/lib/image";
import {
  ACCENTS, GRIDS, HEADERS, SECTION_HINT, SECTION_LABEL, TYPES,
  type GridKey, type HeaderKey, type PreviewMessage, type SiteConfig, type SiteSettings, type TypeKey,
  isVenueRole, siteOf,
} from "@/lib/site";

type Extra = { store_name: string; tagline: string; banner_url: string };

// ── Small preset tiles ──────────────────────────────────────────────
function Tile({ on, onClick, label, hint, children }: { on: boolean; onClick: () => void; label: string; hint: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn("flex flex-col gap-2 rounded-card border-hair bg-surface p-2.5 text-left transition", on ? "border-ink shadow-hard-1" : "border-line hover:border-ink")}>
      <span className="relative block h-16 overflow-hidden rounded-control bg-sunken">{children}
        {on && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-pill border-outline border-ink bg-mango text-on-mango"><Check size={11} strokeWidth={3} aria-hidden /></span>}
      </span>
      <span className="flex flex-col">
        <span className="font-ui text-label font-semibold text-fg">{label}</span>
        <span className="font-ui text-caption leading-snug text-fg-3">{hint}</span>
      </span>
    </button>
  );
}

const bar = (w: string, extra = "") => <span className={cn("block h-1.5 rounded-pill bg-[rgba(20,20,20,0.72)]", w, extra)} />;

function HeaderSketch({ k }: { k: HeaderKey }) {
  if (k === "statement") return <span className="absolute inset-0 flex flex-col justify-end gap-1 bg-[var(--a)] p-2"><span className="block h-1.5 w-2/3 rounded-pill bg-white" /><span className="block h-1.5 w-1/3 rounded-pill bg-white/70" /></span>;
  if (k === "split") return <span className="absolute inset-0 grid grid-cols-2 items-center gap-2 p-2"><span className="flex flex-col gap-1">{bar("w-full")}{bar("w-2/3", "opacity-50")}</span><span className="h-full rounded bg-[var(--a)]" /></span>;
  return <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2">{bar("w-2/3")}<span className="block h-1 w-4 rounded-pill bg-[var(--a)]" />{bar("w-1/3", "opacity-50")}</span>;
}

function GridSketch({ k }: { k: GridKey }) {
  if (k === "salon") return <span className="absolute inset-0 flex gap-1 p-2">{[["h-6", "h-4"], ["h-3", "h-7"], ["h-5", "h-5"]].map((c, i) => <span key={i} className="flex flex-1 flex-col gap-1">{c.map((h, j) => <span key={j} className={cn("block rounded-sm bg-[rgba(20,20,20,0.2)]", h)} />)}</span>)}</span>;
  if (k === "single") return <span className="absolute inset-0 flex flex-col items-center gap-1 p-2"><span className="block h-9 w-2/3 rounded-sm bg-[rgba(20,20,20,0.2)]" />{bar("w-1/4", "opacity-50")}</span>;
  return <span className="absolute inset-0 grid grid-cols-4 gap-1 p-2">{Array.from({ length: 8 }).map((_, i) => <span key={i} className="block rounded-sm bg-[rgba(20,20,20,0.2)]" />)}</span>;
}

function TypeSketch({ k }: { k: TypeKey }) {
  return (
    <span className={cn("absolute inset-0 grid place-items-center text-[30px] text-fg", k === "classic" ? "site-serif" : "font-display font-extrabold")}>Aa</span>
  );
}

// ── Page ────────────────────────────────────────────────────────────
export default function SiteEditorPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [hadSite, setHadSite] = useState(true);
  const { celebrate } = useJourney();
  const [role, setRole] = useState<string | null>(null);
  const [site, setSite] = useState<SiteConfig | null>(null);
  const [extra, setExtra] = useState<Extra>({ store_name: "", tagline: "", banner_url: "" });
  const [snapshot, setSnapshot] = useState("");
  const [device, setDevice] = useState<"desktop" | "phone">(() => (typeof window !== "undefined" && window.innerWidth < 1024 ? "phone" : "desktop"));
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState<null | "look" | "top" | "sections" | "about" | "lang">(null);
  const { t } = useT();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [scale, setScale] = useState(1);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const spaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setUid(user.id);
      const [{ data: prof }, { data: ss }] = await Promise.all([
        sb.from("profiles").select("username, role").eq("id", user.id).single(),
        sb.from("store_settings").select("*").eq("user_id", user.id).maybeSingle(),
      ]);
      setUsername(prof?.username || null);
      setHadSite(!!ss);
      setRole(prof?.role || null);
      const s = siteOf((ss as SiteSettings | null)?.site, prof?.role);
      const e = { store_name: ss?.store_name || "", tagline: ss?.tagline || "", banner_url: ss?.banner_url || "" };
      setSite(s); setExtra(e);
      setSnapshot(JSON.stringify({ s, e }));
    });
  }, []);

  // Send the current look to the preview.
  const push = useCallback(() => {
    if (!site) return;
    const msg: PreviewMessage = { type: "site-preview", site, settings: { store_name: extra.store_name || null, tagline: extra.tagline || null, banner_url: extra.banner_url || null } };
    frame.current?.contentWindow?.postMessage(msg, window.location.origin);
  }, [site, extra]);
  useEffect(() => { push(); }, [push]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === window.location.origin && e.data?.type === "site-preview-ready") push(); };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [push]);

  // Fit the preview frame to the space it has.
  const width = device === "desktop" ? 1280 : 390;
  // Full screen: the preview fills the screen and scrolls inside, like the real page.
  const [screenH, setScreenH] = useState(800);
  useEffect(() => {
    const sync = () => setScreenH(window.innerHeight);
    sync(); window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  const frameH = full ? Math.max(480, (screenH - 72) / (scale || 1)) : device === "desktop" ? 800 : 780;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, site === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!site && JSON.stringify({ s: site, e: extra }) !== snapshot;
  const set = (patch: Partial<SiteConfig>) => setSite(s => (s ? { ...s, ...patch } : s));

  async function save() {
    if (!uid || !site) return;
    setSaving(true); setNotice(null);
    const { error } = await createClient().from("store_settings").upsert({
      user_id: uid, site, store_name: extra.store_name.trim() || null, tagline: extra.tagline.trim() || null,
      banner_url: extra.banner_url || null, is_active: true, updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    setSaving(false);
    if (error) { setNotice({ tone: "bad", text: t("ed.save_failed") }); return; }
    setSnapshot(JSON.stringify({ s: site, e: extra }));
    const first = !hadSite;
    setHadSite(true);
    const shown = await celebrate("site_live", {
      title: t("ed.live"),
      body: venue ? t("ed.live_venue") : t("ed.live_artist"),
      primary: username ? { label: t("ed.open_site"), href: `/${username}` } : undefined,
    }, first);
    if (shown) return;
    setNotice({ tone: "ok", text: t("ed.saved") });
    setTimeout(() => setNotice(n => (n?.tone === "ok" ? null : n)), 3000);
  }

  /** Upload one image; returns its public address or null. */
  async function sendImage(file: File, name: string): Promise<string | null> {
    if (!uid) return null;
    if (!isPicture(file)) { setNotice({ tone: "bad", text: t("ed.img_type") }); return null; }
    file = await prepareImage(file);
    if (file.size > 10 * 1024 * 1024) { setNotice({ tone: "bad", text: t("ed.img_big") }); return null; }
    const ext = imageExt(file);
    const path = `${uid}/${name}-${Date.now()}.${ext}`;
    try {
      const res = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, contentType: file.type }) });
      const { signedUrl } = await res.json();
      if (!signedUrl) throw new Error("no url");
      const put = await fetch(signedUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type, "cache-control": `max-age=${IMAGE_CACHE_SECONDS}` } });
      if (!put.ok) throw new Error("upload failed");
      return createClient().storage.from("artwork-images").getPublicUrl(path).data.publicUrl;
    } catch {
      setNotice({ tone: "bad", text: t("ed.img_failed") });
      return null;
    }
  }

  async function upload(file: File) {
    setUploading(true); setNotice(null);
    const url = await sendImage(file, "store-banner");
    if (url) setExtra(p => ({ ...p, banner_url: url }));
    setUploading(false);
  }

  async function addSpace(files: FileList) {
    if (!site) return;
    setUploading(true); setNotice(null);
    const room = 6 - (site.space_images?.length || 0);
    const urls: string[] = [];
    for (const f of Array.from(files).slice(0, room)) {
      const u = await sendImage(f, "space");
      if (u) urls.push(u);
    }
    setSite(s => (s ? { ...s, space_images: [...(s.space_images || []), ...urls] } : s));
    setUploading(false);
  }

  function moveSection(i: number, dir: -1 | 1) {
    if (!site) return;
    const j = i + dir;
    if (j < 0 || j >= site.sections.length) return;
    const arr = [...site.sections];
    [arr[i], arr[j]] = [arr[j], arr[i]];
    set({ sections: arr });
  }

  if (!site) {
    return <div className="grid gap-6 lg:grid-cols-[380px_1fr]"><Skeleton className="h-[600px] rounded-card" /><Skeleton className="h-[600px] rounded-card" /></div>;
  }

  const venue = isVenueRole(role);
  const accent = ACCENTS.find(a => a.key === site.accent)!;
  const cv = site.cv || [];

  const shortUrl = username ? `${typeof window !== "undefined" ? window.location.host : "artomango.com"}/${username}` : null;
  const onCount = site.sections.filter(x => x.on).length;
  const showBar = dirty || !hadSite;

  return (
    <div className={cn("flex flex-col gap-5", showBar && "pb-24")}>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 leading-tight text-fg">{t("site.title")}</h1>
        {shortUrl && <a href={`/${username}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 self-start font-ui text-body text-fg-2 hover:text-fg">{shortUrl} <ExternalLink size={14} aria-hidden /></a>}
      </header>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* ── Controls ── */}
        <div className="order-2 flex flex-col gap-5 lg:order-1" style={{ ["--a" as string]: accent.color }}>
          <section className="flex flex-col gap-2">
            <h2 className="px-1 font-ui text-label font-bold uppercase tracking-[0.04em] text-fg-3">{t("site.look")}</h2>
            <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:px-0" role="radiogroup" aria-label={t("site.accent")}>
              {ACCENTS.map(a => (
                <button key={a.key} type="button" role="radio" aria-checked={site.accent === a.key} onClick={() => set({ accent: a.key })}
                  className={cn("am-press flex h-16 w-20 shrink-0 flex-col justify-end rounded-control p-2 text-left font-ui text-caption font-semibold transition",
                    site.accent === a.key ? "border-outline border-ink shadow-hard-1" : "border-hair border-line")}
                  style={{ background: a.color, color: a.on }}>
                  {t(`site.a_${a.key}` as MessageKey)}
                </button>
              ))}
            </div>
          </section>

          <ListSection title={t("site.on_site")}>
            <Row lead={<RowIcon><LayoutGrid size={18} aria-hidden /></RowIcon>} title={t("site.works")} sub={t("site.works_sub")} href="/dashboard/site/works" />
            {!venue && <Row lead={<RowIcon><CircleDollarSign size={18} aria-hidden /></RowIcon>} title={t("site.buy")} sub={t("site.buy_sub")} href="/dashboard/works" />}
            <Row lead={<RowIcon><UserRound size={18} aria-hidden /></RowIcon>} title={venue ? t("site.venue") : t("site.about")} sub={venue ? t("site.venue_sub") : t("site.about_sub")} onClick={() => setPanel("about")} />
            <Row lead={<RowIcon><PanelTop size={18} aria-hidden /></RowIcon>} title={t("site.top")} sub={extra.tagline || t("site.top_sub")} onClick={() => setPanel("top")} />
            <Row lead={<RowIcon><Rows3 size={18} aria-hidden /></RowIcon>} title={t("site.sections")} sub={t("site.sections_sub", { n: onCount })} onClick={() => setPanel("sections")} />
            <Row lead={<RowIcon><Palette size={18} aria-hidden /></RowIcon>} title={t("site.more_look")} sub={t("site.more_look_sub")} onClick={() => setPanel("look")} />
            <Row lead={<RowIcon><Languages size={18} aria-hidden /></RowIcon>} title={t("site.lang")}
              sub={`${site.lang === "cs" ? t("site.lang_cs") : site.lang === "en" ? t("site.lang_en") : t("site.lang_auto")} · ${t("site.lang_row_sub")}`} onClick={() => setPanel("lang")} />
          </ListSection>
        </div>

        {/* ── Live preview: a card on the phone, tap Preview for the whole page ── */}
        <div className="order-1 flex min-w-0 flex-col gap-3 lg:sticky lg:top-[calc(var(--shell-header)+1rem)] lg:order-2">
          {username ? (
            <div className={cn(full ? "fixed inset-0 z-modal flex flex-col bg-page pt-[env(safe-area-inset-top)]" : "relative")}>
              <div className={cn("flex items-center gap-2", full ? "border-b-hair border-line px-4 py-3" : "mb-2 justify-end")}>
                {full && <span className="font-ui text-label font-semibold text-fg">{t("site.preview")}{dirty ? ` · ${t("site.not_saved")}` : ""}</span>}
                {full && (
                  <div role="group" aria-label={t("ed.device")} className="ml-auto flex gap-1 rounded-pill border-hair border-line bg-surface p-1">
                    {([["desktop", Monitor], ["phone", Smartphone]] as const).map(([k, Icon]) => (
                      <button key={k} type="button" aria-pressed={device === k} aria-label={k} onClick={() => setDevice(k)}
                        className={cn("grid h-8 w-10 place-items-center rounded-pill", device === k ? "bg-inverse text-on-inverse" : "text-fg-2 hover:text-fg")}><Icon size={15} aria-hidden /></button>
                    ))}
                  </div>
                )}
                <button type="button" onClick={() => setFull(v => !v)}
                  className={cn("am-press inline-flex h-8 items-center gap-1 rounded-pill px-3 font-ui text-label font-bold", full ? "border-hair border-line bg-surface text-fg" : "bg-inverse text-on-inverse")}>
                  {full ? <><X size={14} aria-hidden /> {t("common.close")}</> : t("site.preview")}
                </button>
              </div>
              <div ref={box} onClick={() => { if (!full && window.innerWidth < 1024) setFull(true); }} className={cn("overflow-hidden bg-surface", full ? "flex-1 overflow-y-auto" : "rounded-card border-outline border-ink shadow-hard-2 lg:max-h-none", !full && "max-h-[300px] lg:max-h-none")}>
                <div className="mx-auto" style={{ width: width * scale, height: frameH * scale }}>
                  <iframe ref={frame} title={t("site.preview")} src={`/${username}?preview=1`} onLoad={push}
                    style={{ width, height: frameH, transform: `scale(${scale})`, transformOrigin: "0 0" }}
                    className={cn("block border-0 bg-page", !full && "pointer-events-none lg:pointer-events-auto")} />
                </div>
              </div>
            </div>
          ) : (
            <NeverEmpty title={t("site.need_name")} body={t("site.need_name_line")}
              action={<ButtonLink variant="secondary" href="/dashboard/you/profile">{t("you.profile")}</ButtonLink>} />
          )}
        </div>
      </div>

      {/* ── Sheets ── */}
      <Sheet open={panel === "look"} onClose={() => setPanel(null)} title={t("site.more_look")}>
        <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <span className="font-ui text-label font-semibold text-fg">{t("ed.type")}</span>
              <div className="grid grid-cols-2 gap-2.5">
                {TYPES.map(x => <Tile key={x.key} on={site.type === x.key} onClick={() => set({ type: x.key })} label={t(`site.t_${x.key}` as MessageKey)} hint={t(`site.t_${x.key}_hint` as MessageKey)}><TypeSketch k={x.key} /></Tile>)}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="font-ui text-label font-semibold text-fg">{t("ed.header")}</span>
              <div className="grid grid-cols-3 gap-2.5">
                {HEADERS.map(h => <Tile key={h.key} on={site.header === h.key} onClick={() => set({ header: h.key })} label={t(`site.h_${h.key}` as MessageKey)} hint={t(`site.h_${h.key}_hint` as MessageKey)}><HeaderSketch k={h.key} /></Tile>)}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className="font-ui text-label font-semibold text-fg">{t("ed.grid")}</span>
              <div className="grid grid-cols-3 gap-2.5">
                {GRIDS.map(g => <Tile key={g.key} on={site.grid === g.key} onClick={() => set({ grid: g.key })} label={t(`site.g_${g.key}` as MessageKey)} hint={t(`site.g_${g.key}_hint` as MessageKey)}><GridSketch k={g.key} /></Tile>)}
              </div>
            </div>
        </div>
      </Sheet>
      <Sheet open={panel === "top"} onClose={() => setPanel(null)} title={t("site.top")}>
        <div className="flex flex-col gap-4">
            <Field label={t("ed.name")} hint={t("ed.name_hint")}>
              {p => <Input {...p} value={extra.store_name} onChange={e => setExtra(x => ({ ...x, store_name: e.target.value }))} />}
            </Field>
            <Field label={t("ed.line")} hint={venue ? t("ed.line_hint_venue") : t("ed.line_hint")}>
              {p => <Input {...p} maxLength={140} value={extra.tagline} onChange={e => setExtra(x => ({ ...x, tagline: e.target.value }))} />}
            </Field>
            <div className="flex flex-col gap-2">
              <span className="font-ui text-label font-semibold text-fg">{t("ed.header_img")}</span>
              <div className="relative aspect-[16/7] overflow-hidden rounded-control border-hair border-line bg-sunken">
                {extra.banner_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img loading="lazy" decoding="async" src={extra.banner_url} alt="" className="h-full w-full object-cover" />
                  : <span className="grid h-full place-items-center px-4 text-center font-ui text-caption text-fg-3">{t("ed.no_img")}</span>}
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  <ImagePlus size={14} aria-hidden /> {uploading ? t("add.uploading") : extra.banner_url ? t("ed.change") : t("ed.add_img")}
                </Button>
                {extra.banner_url && <Button variant="ghost" size="sm" onClick={() => setExtra(x => ({ ...x, banner_url: "" }))}><X size={14} aria-hidden /> {t("ed.remove")}</Button>}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
            </div>
        </div>
      </Sheet>
      <Sheet open={panel === "sections"} onClose={() => setPanel(null)} title={t("site.sections")} description={t("site.sections_line")}>
            <ul className="flex flex-col divide-y divide-line">
              {site.sections.map((s, i) => (
                <li key={s.key} className="flex items-center gap-3 py-2.5">
                  <Switch checked={s.on} label={t(secKey(s.key))} onChange={v => set({ sections: site.sections.map(x => (x.key === s.key ? { ...x, on: v } : x)) })} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cn("font-ui text-body-sm font-semibold", s.on ? "text-fg" : "text-fg-3")}>{t(secKey(s.key))}</span>
                    <span className="truncate font-ui text-caption text-fg-3">{t(`site.hint_${s.key}` as MessageKey)}</span>
                  </span>
                  <span className="flex shrink-0">
                    <Button variant="ghost" size="icon" aria-label={t("ed.move_up", { name: t(secKey(s.key)) })} disabled={i === 0} onClick={() => moveSection(i, -1)}><ArrowUp size={14} aria-hidden /></Button>
                    <Button variant="ghost" size="icon" aria-label={t("ed.move_down", { name: t(secKey(s.key)) })} disabled={i === site.sections.length - 1} onClick={() => moveSection(i, 1)}><ArrowDown size={14} aria-hidden /></Button>
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/dashboard/site/works" className="font-ui text-body-sm font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              {t("ed.featured_link")}
            </Link>
      </Sheet>
      <Sheet open={panel === "about"} onClose={() => setPanel(null)} title={venue ? t("site.venue") : t("site.about")}>
        <div className="flex flex-col gap-4">
          {venue ? (<>
              <Field label={t("ed.perspective")} hint={t("ed.perspective_hint")}>
                {p => <Textarea {...p} rows={3} maxLength={400} value={site.perspective || ""} placeholder={t("ed.perspective_ph")} onChange={e => set({ perspective: e.target.value })} />}
              </Field>
              <p className="font-ui text-caption text-fg-3">{t("ed.bio_venue")} <Link href="/dashboard/you/profile" className="underline underline-offset-2">{t("ed.your_profile")}</Link>.</p>
              <div className="flex flex-col gap-2">
                <span className="font-ui text-label font-semibold text-fg">{t("ed.space_photos")}</span>
                <div className="grid grid-cols-3 gap-2">
                  {(site.space_images || []).map(src => (
                    <span key={src} className="group relative aspect-square overflow-hidden rounded-control bg-sunken">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="" className="h-full w-full object-cover" />
                      <button type="button" aria-label={t("ed.remove_photo")} onClick={() => set({ space_images: (site.space_images || []).filter(x => x !== src) })}
                        className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-pill border-hair border-ink bg-surface"><X size={12} aria-hidden /></button>
                    </span>
                  ))}
                  {(site.space_images?.length || 0) < 6 && (
                    <button type="button" onClick={() => spaceRef.current?.click()} disabled={uploading}
                      className="grid aspect-square place-items-center rounded-control border-hair border-dashed border-line-strong font-ui text-caption text-fg-3 hover:border-ink hover:text-fg">
                      <span className="flex flex-col items-center gap-1"><ImagePlus size={16} aria-hidden />{uploading ? t("add.uploading") : t("ed.add")}</span>
                    </button>
                  )}
                </div>
                <input ref={spaceRef} type="file" accept="image/*" multiple className="hidden" onChange={e => { if (e.target.files?.length) addSpace(e.target.files); e.target.value = ""; }} />
              </div>
              <Field label={t("ed.space")} hint={t("ed.space_hint")}>
                {p => <Textarea {...p} rows={3} maxLength={600} value={site.space_note || ""} onChange={e => set({ space_note: e.target.value })} />}
              </Field>
              <Field label={t("ed.open_hours")}>
                {p => <Textarea {...p} rows={2} maxLength={200} value={site.hours || ""} placeholder={t("ed.hours_ph")} onChange={e => set({ hours: e.target.value })} />}
              </Field>
          </>) : (<>
              <Field label={t("ed.statement")} hint={t("ed.statement_hint")}>
                {p => <Textarea {...p} rows={3} maxLength={400} value={site.statement || ""} onChange={e => set({ statement: e.target.value })} />}
              </Field>
              <p className="font-ui text-caption text-fg-3">{t("ed.bio")} <Link href="/dashboard/you/profile" className="underline underline-offset-2">{t("ed.your_profile")}</Link>.</p>
              <div className="flex flex-col gap-2">
                <span className="font-ui text-label font-semibold text-fg">{t("site.cv")}</span>
                {cv.length === 0 && <span className="font-ui text-caption text-fg-3">{t("ed.cv_hint")}</span>}
                {cv.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input aria-label={t("ed.cv_year")} placeholder="2025" value={c.year} className="w-20 shrink-0"
                      onChange={e => set({ cv: cv.map((x, j) => (j === i ? { ...x, year: e.target.value } : x)) })} />
                    <Input aria-label={t("ed.cv_what")} placeholder={t("ed.cv_ph")} value={c.text} className="min-w-0 flex-1"
                      onChange={e => set({ cv: cv.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
                    <Button variant="ghost" size="icon" aria-label={t("ed.cv_remove")} onClick={() => set({ cv: cv.filter((_, j) => j !== i) })}><Trash2 size={14} aria-hidden /></Button>
                  </div>
                ))}
                <Button variant="secondary" size="sm" className="self-start" onClick={() => set({ cv: [...cv, { year: String(new Date().getFullYear()), text: "" }] })}>
                  <Plus size={14} aria-hidden /> {t("ed.cv_add")}
                </Button>
              </div>
          </>)}
        </div>
      </Sheet>

      <Sheet open={panel === "lang"} onClose={() => setPanel(null)} title={t("site.lang")} description={t("site.lang_hint2")}>
        <Segmented label={t("site.lang")} value={site.lang ?? "auto"} onChange={v => set({ lang: v === "auto" ? undefined : v })}
          options={[{ value: "auto", label: t("site.lang_auto") }, { value: "cs", label: t("site.lang_cs") }, { value: "en", label: t("site.lang_en") }]} />
      </Sheet>

      {/* ── Publish ── */}
      {showBar && (
        <div className="am-bar-up fixed inset-x-0 z-nav mx-auto flex max-w-[640px] gap-3 border-t-hair border-line bg-page px-4 pb-3 pt-3 lg:left-[var(--shell-rail)]"
          style={{ bottom: "var(--tabbar-space, 0px)" }}>
          <button type="button" onClick={save} disabled={saving}
            className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-2 disabled:opacity-60">
            <Check size={18} aria-hidden /> {saving ? t("site.saving") : !hadSite ? t("site.publish_first") : t("site.publish")}
          </button>
        </div>
      )}
    </div>
  );
}
