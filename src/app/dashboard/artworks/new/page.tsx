"use client";
// Add a work, one question at a time.
//
//   1. Photos (the first is the cover)
//   2. Title, or one tap for "Untitled". The work is saved here, so
//      everything after this is optional and nothing is ever lost.
//   3. Finished, or still working on it
//   4. Medium · 5. Size · 6. Year · 7. Price · 8. Open to a wall
//
// Every question after the title has an easy way out ("I don't know
// yet"), and each answer is saved as soon as it's given. What's skipped
// shows up later as a gentle nudge (Home, the work's page).
//
// /dashboard/artworks/new?finish=<id> asks only what a saved work is
// still missing to be ready to place: photo, size, price.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera as CameraIcon, Check, Globe, X } from "lucide-react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, ButtonLink, Chip, Input, Select, cn } from "@/components/ui";
import { CURRENCIES, Dropzone, ImageThumb, MAX_IMAGES, WALL_TERMS, type ArtType } from "../_form/parts";
import { type PlaceArtwork, missingForWall, needText, wallReady } from "@/lib/places";
import { useJourney } from "@/components/journey/JourneyProvider";
import { Burst } from "@/components/journey/Burst";
import { IMAGE_CACHE_SECONDS, isPicture, photoProblem, prepareImage, uploadable } from "@/lib/image";
import { track } from "@/lib/analytics";
import { insertOnce, newId } from "@/lib/once";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { formatMoney, parseDecimal, typedDecimal } from "@/lib/format";
import { isObject } from "@/lib/art-kind";
import { useFinePointer } from "@/lib/use-wide";

// Columns from database/migrations/20261221_art_kinds.sql. Until it has run,
// a save that hits one of them is tried again without them.
const NEW_COLS = ["weight_kg", "diameter_cm", "set_of", "print_signed", "edition_open", "edition_ap", "series"];
const withoutNew = <T extends Record<string, unknown>>(f: T): T => Object.fromEntries(Object.entries(f).filter(([k]) => !NEW_COLS.includes(k))) as T;
const newColError = (e: { message?: string } | null | undefined) => !!e && NEW_COLS.some(c => (e.message || "").includes(c));

type Step = "photos" | "details" | "title" | "finished" | "medium" | "size" | "year" | "price" | "wall" | "done";

// Every kind of work gets its own chip (the testers made tapestries, prints,
// photos and ceramics, not only paintings). Prints and photos come in editions;
// digital work has no size to ask about.
const MEDIUMS = [
  { key: "add.m_oil_canvas", type: "physical" }, { key: "add.m_acrylic", type: "physical" }, { key: "add.m_watercolour", type: "physical" },
  { key: "add.m_ink", type: "physical" }, { key: "add.m_drawing", type: "physical" }, { key: "add.m_mixed", type: "mixed" },
  { key: "add.m_print", type: "print" }, { key: "add.m_screenprint", type: "print" }, { key: "add.m_linocut", type: "print" },
  { key: "add.m_etching", type: "print" }, { key: "add.m_riso", type: "print" }, { key: "add.m_photo", type: "print" },
  { key: "add.m_digital", type: "digital" }, { key: "add.m_textile", type: "physical" }, { key: "add.m_ceramics", type: "physical" },
  { key: "add.m_sculpture", type: "physical" }, { key: "add.m_glass", type: "physical" },
] as const satisfies readonly { key: MessageKey; type: ArtType }[];

type Photo = { key: string; preview: string; url: string | null; failed?: boolean };

type Work = PlaceArtwork & { art_type?: ArtType | null; year?: number | null; images: string[] };

export default function AddWorkPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [finishId, setFinishId] = useState<string | null>(null);
  const [work, setWork] = useState<Work | null>(null);     // set once saved
  const [steps, setSteps] = useState<Step[]>(["photos", "details", "size", "done"]);
  const [at, setAt] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Answers
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState("");
  const [finished, setFinished] = useState<boolean | null>(null);
  const [medium, setMedium] = useState("");
  const [artType, setArtType] = useState<ArtType>("physical");
  const [w, setW] = useState(""); const [h, setH] = useState(""); const [d, setD] = useState("");
  const [year, setYear] = useState("");
  const [price, setPrice] = useState(""); const [currency, setCurrency] = useState("CZK");
  const [lastMedium, setLastMedium] = useState("");
  // Sizes you used lately, one tap away (Dec 2026 testers: "I paint the same 3 formats").
  const [recentSizes, setRecentSizes] = useState<[number, number, number | null][]>([]);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [priceMode, setPriceMode] = useState<"price" | "nfs" | "ask" | "unknown">("price");
  // A price that looks like a slip (0 Kč, or ten times your usual) is asked about once.
  const [priceWarn, setPriceWarn] = useState<"zero" | "high" | "low" | null>(null);
  const [priceOk, setPriceOk] = useState<string | null>(null);
  // Prints: numbered or open edition, signed, artist's proofs. Objects: round, weight, a set.
  const [edKind, setEdKind] = useState<"numbered" | "open" | "unique">("numbered");
  const [edAp, setEdAp] = useState(""); const [signed, setSigned] = useState(true);
  const [round, setRound] = useState(false); const [kg, setKg] = useState(""); const [setOf, setSetOf] = useState("");
  const [openWall, setOpenWall] = useState(true);
  const [mediumOther, setMediumOther] = useState(false);
  const [yearOther, setYearOther] = useState(false);
  const [edOf, setEdOf] = useState("");
  const { t, tn, locale } = useT();

  const uploads = useRef<Record<string, Promise<string | null>>>({});
  // Picked once: a second tap or a retry on a bad connection can't save the work twice.
  const workId = useRef(newId());
  const firstAt = useRef<number | null>(null);
  useEffect(() => { if (firstAt.current === null && userId) firstAt.current = at; }, [userId, at]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const n = e.state?.amAdd;
      setError("");
      setAt(typeof n === "number" ? n : firstAt.current ?? 0);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Who, which currency they use, and whether we're finishing a saved work.
  useEffect(() => {
    const finish = new URLSearchParams(window.location.search).get("finish");
    setFinishId(finish);
    const sb = createClient();
    sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      setUserId(user.id);
      const { data: last } = await sb.from("artworks").select("currency").eq("user_id", user.id)
        .not("currency", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (last?.currency) setCurrency(String(last.currency).toUpperCase());
      const { data: mine } = await sb.from("artworks").select("medium, price, currency, width_cm, height_cm, depth_cm, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
      const ms = (mine || []) as { medium: string | null; price: number | null; currency: string | null; width_cm: number | null; height_cm: number | null; depth_cm: number | null }[];
      const seen = new Set<string>(); const sizes: [number, number, number | null][] = [];
      for (const m of ms) {
        if (!m.width_cm || !m.height_cm) continue;
        const k = `${Number(m.width_cm)}x${Number(m.height_cm)}x${m.depth_cm ? Number(m.depth_cm) : ""}`;
        if (seen.has(k)) continue;
        seen.add(k); sizes.push([Number(m.width_cm), Number(m.height_cm), m.depth_cm ? Number(m.depth_cm) : null]);
        if (sizes.length === 3) break;
      }
      setRecentSizes(sizes);
      setLastMedium(ms.find(m => m.medium)?.medium || "");
      const prices = ms.filter(m => m.price != null && (!m.currency || m.currency.toUpperCase() === (last?.currency || "CZK").toUpperCase())).map(m => Number(m.price)).sort((a, b) => a - b);
      if (prices.length) setRange([prices[0], prices[prices.length - 1]]);
      if (!finish) return;
      const { data: a } = await sb.from("artworks").select("*").eq("id", finish).eq("user_id", user.id).maybeSingle();
      if (!a) { setFinishId(null); return; }
      const wk = { ...a, images: a.images || [] } as Work;
      setWork(wk); setTitle(wk.title || ""); setArtType((wk.art_type as ArtType) || "physical"); setMedium(String((a as { medium?: string }).medium || ""));
      if (wk.currency) setCurrency(String(wk.currency).toUpperCase());
      setPhotos(wk.images.map(u => ({ key: u, preview: u, url: u })));
      const need = missingForWall(wk);
      const s: Step[] = [];
      if (need.includes("a photo")) s.push("photos");
      if (need.includes("its size")) s.push("size");
      if (need.includes("a price")) s.push("price");
      setSteps([...s, "done"]);
      setAt(0);
    });
  }, []);

  const step = steps[at];
  const { win, toast } = useJourney();
  // Several photos at once: one work seen from many sides, or many works?
  // (Dec 2026 testers dropped 6 paintings and got one work with 6 photos.)
  const [kind, setKind] = useState<"one" | null>(null);
  // Many works at once: what they share, typed once.
  const [seriesOpen, setSeriesOpen] = useState(false);
  const [seriesName, setSeriesName] = useState("");
  const [titles, setTitles] = useState<string[]>([]);
  const [first, setFirst] = useState(false);
  const [camOk, setCamOk] = useState<boolean | null>(null);
  // The camera opens only when the person taps "Take a photo" (never by itself).
  const [cam, setCam] = useState(false);
  // Known only in the browser: checked after the first paint so the server page and the phone agree.
  const [canCam, setCanCam] = useState(false);
  // On a laptop the big "Take a photo" button isn't the main way in: files are.
  const fine = useFinePointer();
  useEffect(() => { setCanCam(!!navigator.mediaDevices?.getUserMedia); }, []);

  // The very first work in the studio gets a small moment.
  useEffect(() => {
    if (step !== "done" || finishId || !userId) return;
    createClient().from("artworks").select("id", { count: "exact", head: true }).eq("user_id", userId).then(async ({ count }) => {
      const fresh = await win("first_work");
      setFirst(fresh && count === 1);
    });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  // Size only makes sense for things you can hang.
  const flow = useMemo(() => steps.filter(s => !(s === "size" && artType === "digital")
    && !((s === "price" || s === "wall") && finished === false)), [steps, artType, finished]);
  const idx = flow.indexOf(step);
  const questions = flow.filter(s => s !== "done").length;

  // Each step is a history entry, so the phone's Back goes one step back and
  // keeps what was typed (Dec 2026 testers: Back left the flow and lost the title).
  function next() {
    setError("");
    const i = flow.indexOf(step);
    const n = steps.indexOf(flow[i + 1] ?? "done");
    try { window.history.pushState({ ...window.history.state, amAdd: n }, ""); } catch { /* old browser: steps still work */ }
    setAt(n);
  }
  function back() {
    setError("");
    const i = flow.indexOf(step);
    if (i <= 0) return;
    if (typeof window.history.state?.amAdd === "number") { window.history.back(); return; }
    setAt(steps.indexOf(flow[i - 1]));
  }

  // ── Photos: upload as soon as they're picked ──
  function addPhotos(files: FileList | File[] | null) {
    if (!files || !userId) return;
    const sb = createClient();
    const picked = Array.from(files).filter(isPicture).slice(0, MAX_IMAGES - photos.length);
    if (!picked.length && Array.from(files).length) { setError(t("add.err_pick")); return; }
    const added = picked.map((f, i) => {
      const key = `${Date.now()}-${i}-${f.name}`;
      // Shrunk and turned into WebP first (lib/image), then uploaded.
      uploads.current[key] = prepareImage(f).then(img => {
        if (!uploadable(img)) { setError(photoProblem(f)); return null; }
        const ext = img.name.split(".").pop() || "jpg";
        const path = `artworks/${userId}/${key.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9.-]/g, "")}.${ext}`;
        return sb.storage.from("avatars").upload(path, img, { upsert: true, contentType: img.type, cacheControl: IMAGE_CACHE_SECONDS })
          .then(({ error: e }) => (e ? null : sb.storage.from("avatars").getPublicUrl(path).data.publicUrl));
      })
        .catch(() => null)
        .then(url => {
          setPhotos(p => p.map(x => (x.key === key ? { ...x, url, failed: !url } : x)));
          return url;
        });
      return { key, preview: URL.createObjectURL(f), url: null };
    });
    setPhotos(p => [...p, ...added]);
  }
  const removePhoto = (key: string) => { delete uploads.current[key]; setPhotos(p => p.filter(x => x.key !== key)); };
  const makeCover = (key: string) => setPhotos(p => [...p.filter(x => x.key === key), ...p.filter(x => x.key !== key)]);
  const uploading = photos.some(p => !p.url && !p.failed);

  async function photoUrls() {
    await Promise.all(Object.values(uploads.current));
    return photos.map(p => p.url).filter((u): u is string => !!u);
  }

  // ── Save ──
  async function update(fields: Record<string, unknown>) {
    if (!work) return true;
    setBusy(true);
    let { error: e } = await createClient().from("artworks").update(fields).eq("id", work.id);
    if (newColError(e)) ({ error: e } = await createClient().from("artworks").update(withoutNew(fields)).eq("id", work.id));
    setBusy(false);
    if (e) { setError(t("add.err_save")); return false; }
    setWork(wk => (wk ? { ...wk, ...fields } as Work : wk));
    return true;
  }

  async function saveTitle(name: string) {
    if (!userId) return;
    if (busy) return;
    if (work) { if (await update({ title: name })) next(); return; }
    setBusy(true); setError("");
    const images = await photoUrls();
    const { data, error: e } = await insertOnce(createClient(), "artworks", {
      id: workId.current, user_id: userId, title: name, images, art_type: "physical", status: "complete", currency,
      authentication_status: "original",
    });
    setBusy(false);
    if (e || !data) { setError(e?.hint === "rate_limited" ? e.message : t("add.err_offline")); return; }
    track("work_added", { from: "add" });
    setWork({ ...data, images: data.images || [] } as Work);
    next();
  }

  // One screen of details (W5): title, medium, year, price, open to a wall.
  async function saveDetails(skipAll = false) {
    if (!userId || busy) return;
    if (!skipAll && priceMode === "price" && priceSlip(price)) return;
    const fields: Record<string, unknown> = skipAll ? { title: title.trim() || t("add.untitled") } : {
      title: title.trim() || t("add.untitled"),
      medium: medium.trim() || null, art_type: artType,
      year: num(year),
      ...(artType === "print" ? (
        edKind === "unique" ? { edition_total: null, edition_open: false, edition_ap: null, print_signed: signed }
          : edKind === "open" ? { edition_total: null, edition_open: true, edition_ap: num(edAp), print_signed: signed }
            : { edition_total: num(edOf), edition_open: false, edition_ap: num(edAp), print_signed: signed }) : {}),
      ...(priceMode === "price" && num(price) != null ? { price: num(price), currency, status: "available", sale_method: "direct" }
        : priceMode === "nfs" ? { price: null, sale_method: "not_for_sale" }
          : priceMode === "ask" ? { price: null, status: "available", sale_method: "price_on_request" } : {}),
      wall_terms: openWall ? "either" : null,
    };
    if (work) { if (await update(fields)) next(); return; }
    setBusy(true); setError("");
    const images = await photoUrls();
    const row = { id: workId.current, user_id: userId, images, art_type: "physical", status: "complete", currency, authentication_status: "original", ...fields };
    let { data, error: e } = await insertOnce(createClient(), "artworks", row);
    if (newColError(e)) ({ data, error: e } = await insertOnce(createClient(), "artworks", withoutNew(row)));
    setBusy(false);
    if (e || !data) { setError(e?.hint === "rate_limited" ? e.message : t("common.try_again")); return; }
    track("work_added", { from: "add" });
    setWork({ ...data, images: data.images || [] } as Work);
    next();
  }

  /**
   * Every photo becomes its own work. With a series (round 2 testers: a
   * printmaker adds 3 prints at once), the details they share are typed once
   * and each work only needs its own title.
   */
  async function splitPhotos(shared: Record<string, unknown> = {}, titles: string[] = []) {
    if (!userId || busy) return;
    setBusy(true); setError("");
    const urls = await photoUrls();
    const sb = createClient();
    let made = 0;
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const row = {
        id: i === 0 ? workId.current : newId(), user_id: userId, title: titles[i]?.trim() || (shared.series ? `${shared.series} ${i + 1}` : t("add.untitled")), images: [url],
        art_type: "physical", status: "complete", currency, authentication_status: "original", wall_terms: "either", ...shared,
      };
      let { error: e } = await insertOnce(sb, "artworks", row);
      if (newColError(e)) ({ error: e } = await insertOnce(sb, "artworks", withoutNew(row)));
      if (!e) made++;
    }
    setBusy(false);
    if (!made) { setError(t("add.err_offline")); return; }
    track("work_added", { from: "add_split", n: made });
    toast({ title: t("add.split_done", { n: made }), body: t("add.split_next"), tone: "ok" });
    router.push("/dashboard/works");
  }

  /** Photos in: the work is saved right away as a draft, so leaving now loses nothing. */
  async function saveDraft() {
    if (!userId || busy) return;
    setBusy(true); setError("");
    const images = await photoUrls();
    const { data, error: e } = await insertOnce(createClient(), "artworks", {
      id: workId.current, user_id: userId, title: t("add.untitled"), images, art_type: "physical", status: "complete", currency,
      authentication_status: "original",
    });
    setBusy(false);
    if (e || !data) { next(); return; }   // offline: the details step tries again
    track("work_added", { from: "add" });
    setWork({ ...data, images: data.images || [] } as Work);
    next();
  }

  async function savePhotosOnly() {
    const images = await photoUrls();
    if (await update({ images })) next();
  }

  const answer = (fields: Record<string, unknown>) => async () => { if (await update(fields)) next(); };

  /** 0 Kč, or ten times more (or less) than your usual: ask once before saving. True = stop and ask. */
  function priceSlip(v: string): boolean {
    const p = parseDecimal(v);
    if (p == null || priceOk === v) return false;
    const warn = p === 0 ? "zero" : range && p > range[1] * 10 ? "high" : range && p * 10 < range[0] ? "low" : null;
    setPriceWarn(warn);
    if (warn) setPriceOk(v);   // the second tap goes through
    return !!warn;
  }
  const slipNote = priceWarn && (
    <div role="alert" className="flex basis-full flex-col gap-1 rounded-control border-hair border-bad bg-bad-well px-3 py-2.5 font-ui text-body-sm text-fg">
      <b>{priceWarn === "zero" ? t("add.zero_q") : t("add.big_q", { price: formatMoney(parseDecimal(price) ?? 0, currency) ?? "" })}</b>
      <span className="text-fg-2">{priceWarn === "zero" ? t("add.zero_body") : t("add.big_body", { range: range ? `${formatMoney(range[0], currency)} – ${formatMoney(range[1], currency)}` : "" })}</span>
    </div>
  );
  const skip = () => next();

  const num = parseDecimal;
  const thisYear = new Date().getFullYear();

  // ── Screens ──
  let body: React.ReactNode = null;

  if (step === "photos" && cam && camOk !== false) {
    // Portalled: full screen means the whole screen, whatever the page is doing.
    return createPortal(
      <Camera photos={photos} onShot={f => addPhotos([f])} onPick={f => { addPhotos(f); setCam(false); }} onFail={() => { setCamOk(false); setCam(false); }}
        onNext={() => { setCam(false); if (work) savePhotosOnly(); else next(); }} busy={uploading || busy} onClose={() => setCam(false)} />,
      document.body,
    );
  }

  if (step === "details") {
    const yearNow = new Date().getFullYear();
    // The same medium in the other language counts once ("Oil on canvas" = "Olej na plátně").
    const same: Record<string, string> = { "oil on canvas": t("add.m_oil_canvas"), "olej na plátně": t("add.m_oil_canvas"), acrylic: t("add.m_acrylic"), akryl: t("add.m_acrylic") };
    const last = same[lastMedium.trim().toLowerCase()] ?? lastMedium;
    const known = MEDIUMS.map(m => ({ label: t(m.key), type: m.type as ArtType }));
    // What they used last goes first; the rest keep their order.
    const lastKnown = known.find(m => m.label.toLowerCase() === last.trim().toLowerCase());
    const mediums = last ? [lastKnown ?? { label: last, type: artType }, ...known.filter(m => m !== lastKnown)] : known;
    const priceChips = range ? Array.from(new Set([range[0], range[1]])) : [];
    const editioned = artType === "print";
    body = (
      <form className="flex flex-col gap-5" onSubmit={e => { e.preventDefault(); saveDetails(); }}>
        <h1 className="font-display text-display leading-none text-fg">{t("add.details")}</h1>
        <label className="flex flex-col gap-1.5">
          <span className="font-ui text-label font-semibold text-fg-2">{t("add.title")}</span>
          <Input value={title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder={t("add.title_ph")} className="h-14 rounded-card border-ink text-body" />
        </label>
        <Group label={t("add.medium")} tag={lastMedium ? t("add.same") : undefined}>
          {mediums.map(m => <BigChip key={m.label} small on={!mediumOther && medium === m.label} onClick={() => { setMedium(m.label); setMediumOther(false); setArtType(m.type); }}>{m.label}</BigChip>)}
          <BigChip small on={mediumOther} onClick={() => { setMediumOther(true); setMedium(""); setArtType("physical"); }}>{t("add.other")}</BigChip>
          {mediumOther && <Input value={medium} onChange={e => setMedium(e.target.value)} placeholder={t("add.medium_ph")} className="h-12 basis-full" />}
        </Group>
        {editioned && (
          <Group label={t("add.edition")}>
            {(["numbered", "open", "unique"] as const).map(k => (
              <BigChip key={k} small on={edKind === k} onClick={() => setEdKind(k)}>{t(`add.ed_${k}` as MessageKey)}</BigChip>
            ))}
            {edKind !== "unique" && (
              <span className="flex basis-full flex-wrap items-center gap-2">
                {edKind === "numbered" && (
                  <label className="flex items-center gap-2 font-ui text-body text-fg-2">
                    {t("add.ed_copies")}
                    <Input inputMode="numeric" value={edOf} maxLength={5} onChange={e => setEdOf(e.target.value.replace(/\D/g, ""))} placeholder="40" className="h-12 w-20 text-center text-body" />
                  </label>
                )}
                <label className="flex items-center gap-2 font-ui text-body text-fg-2">
                  {t("add.ed_ap")}
                  <Input inputMode="numeric" value={edAp} maxLength={3} onChange={e => setEdAp(e.target.value.replace(/\D/g, ""))} placeholder="0" className="h-12 w-16 text-center text-body" />
                </label>
              </span>
            )}
            <BigChip small on={signed} onClick={() => setSigned(v => !v)}><span className="inline-flex items-center gap-1.5">{signed && <Check size={14} aria-hidden />}{t("add.ed_signed")}</span></BigChip>
          </Group>
        )}
        <Group label={t("add.year")}>
          {[yearNow, yearNow - 1].map(y => <BigChip key={y} on={!yearOther && year === String(y)} onClick={() => { setYear(String(y)); setYearOther(false); }}>{y}</BigChip>)}
          <BigChip on={yearOther} onClick={() => { setYearOther(true); setYear(""); }}>{t("add.earlier")}</BigChip>
          {yearOther && <Input inputMode="numeric" maxLength={4} value={year} onChange={e => setYear(e.target.value.replace(/\D/g, ""))} className="h-12 max-w-[160px] basis-full" />}
        </Group>
        <Group label={t("add.price")} tag={range ? t("add.range", { range: range[0] === range[1] ? formatMoney(range[0], currency)! : `${formatMoney(range[0], currency)} – ${formatMoney(range[1], currency)}` }) : undefined}>
          {/* The price field is always there: type it, or tap one of your usual prices. */}
          <span className="relative basis-full">
            <Input inputMode="decimal" value={priceMode === "price" ? price : ""} aria-label={t("add.price")}
              onChange={e => { setPrice(typedDecimal(e.target.value, locale)); setPriceMode("price"); setPriceWarn(null); }}
              placeholder={t("add.price_type")} className="h-12 pr-12 text-body" />
            <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-ui text-body font-semibold text-fg-3">{currency === "CZK" ? "Kč" : currency}</span>
          </span>
          {priceChips.map(v => <BigChip key={v} small on={priceMode === "price" && price === String(v)} onClick={() => { setPrice(String(v)); setPriceMode("price"); setPriceWarn(null); }}>{formatMoney(v, currency)}</BigChip>)}
          <BigChip small on={priceMode === "ask"} onClick={() => { setPriceMode("ask"); setPriceWarn(null); }}>{t("add.on_request")}</BigChip>
          <BigChip small on={priceMode === "nfs"} onClick={() => { setPriceMode("nfs"); setPriceWarn(null); }}>{t("add.not_for_sale")}</BigChip>
          <BigChip small on={priceMode === "unknown"} onClick={() => { setPriceMode("unknown"); setPriceWarn(null); }}>{t("add.dont_know")}</BigChip>
          {priceMode === "price" && slipNote}
        </Group>
        <button type="button" role="switch" aria-checked={openWall} onClick={() => setOpenWall(v => !v)}
          className="am-press flex items-center gap-4 rounded-card border-outline border-ink bg-surface p-4 text-left shadow-hard-1">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-ui text-body font-bold text-fg">{t("add.open_wall")}</span>
            <span className="font-ui text-body-sm text-fg-3">{t("add.open_wall_sub")}</span>
          </span>
          <span aria-hidden className={cn("relative h-8 w-14 shrink-0 rounded-pill border-outline border-ink transition-colors duration-fast", openWall ? "bg-mango" : "bg-sunken")}>
            <span className={cn("absolute top-0.5 h-6 w-6 rounded-pill border-outline border-ink bg-surface transition-[left] duration-fast", openWall ? "left-[26px]" : "left-0.5")} />
          </span>
        </button>
        <Button type="submit" variant="primary" disabled={busy} className="am-press mt-2 h-14 w-full text-body font-bold">{busy ? t("common.one_moment") : t("add.next")}</Button>
      </form>
    );
  }

  if (step === "photos" && seriesOpen) {
    const known = MEDIUMS.map(m => ({ label: t(m.key), type: m.type as ArtType }));
    const shared = (): Record<string, unknown> => ({
      series: seriesName.trim() || null,
      ...(medium ? { medium, art_type: artType } : {}),
      ...(num(w) && num(h) ? { width_cm: num(w), height_cm: num(h) } : {}),
      ...(num(year) ? { year: num(year) } : {}),
      ...(artType === "print" && edKind === "numbered" && num(edOf) ? { edition_total: num(edOf), print_signed: signed } : artType === "print" && edKind === "open" ? { edition_open: true, print_signed: signed } : {}),
      ...(priceMode === "price" && num(price) != null ? { price: num(price), status: "available", sale_method: "direct" }
        : priceMode === "ask" ? { price: null, status: "available", sale_method: "price_on_request" }
          : priceMode === "nfs" ? { price: null, sale_method: "not_for_sale" } : {}),
    });
    body = (
      <form className="flex flex-col gap-5" onSubmit={e => { e.preventDefault(); if (priceMode === "price" && priceSlip(price)) return; splitPhotos(shared(), titles); }}>
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-h1 leading-tight text-fg">{tn("add.series_title", photos.length)}</h1>
          <p className="font-ui text-body text-fg-2">{t("add.series_hint")}</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-ui text-label font-semibold text-fg-2">{t("add.series_name")}</span>
          <Input value={seriesName} maxLength={120} onChange={e => setSeriesName(e.target.value)} placeholder={t("add.series_ph")} className="h-12 text-body" />
        </label>
        <ul className="flex flex-col gap-2">
          {photos.map((p, i) => (
            <li key={p.key} className="flex items-center gap-3">
              <span className="h-14 w-14 shrink-0 overflow-hidden bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="h-full w-full object-contain" />
              </span>
              <Input value={titles[i] || ""} maxLength={200} aria-label={t("add.series_work_title", { n: i + 1 })}
                onChange={e => setTitles(ts => ts.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={seriesName.trim() ? `${seriesName.trim()} ${i + 1}` : t("add.untitled")} className="h-12 flex-1 text-body" />
            </li>
          ))}
        </ul>
        <Group label={t("add.medium")}>
          {known.map(m => <BigChip key={m.label} small on={medium === m.label} onClick={() => { setMedium(medium === m.label ? "" : m.label); setArtType(medium === m.label ? "physical" : m.type); }}>{m.label}</BigChip>)}
        </Group>
        {artType === "print" && (
          <Group label={t("add.edition")}>
            {(["numbered", "open", "unique"] as const).map(k => <BigChip key={k} small on={edKind === k} onClick={() => setEdKind(k)}>{t(`add.ed_${k}` as MessageKey)}</BigChip>)}
            {edKind === "numbered" && (
              <label className="flex items-center gap-2 font-ui text-body text-fg-2">
                {t("add.ed_copies")}
                <Input inputMode="numeric" value={edOf} maxLength={5} onChange={e => setEdOf(e.target.value.replace(/\D/g, ""))} placeholder="40" className="h-12 w-20 text-center text-body" />
              </label>
            )}
            <BigChip small on={signed} onClick={() => setSigned(v => !v)}><span className="inline-flex items-center gap-1.5">{signed && <Check size={14} aria-hidden />}{t("add.ed_signed")}</span></BigChip>
          </Group>
        )}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <Measure label={t("add.width")} value={w} onChange={setW} />
          <span aria-hidden className="pb-3 font-ui text-body text-fg-3">×</span>
          <Measure label={t("add.height")} value={h} onChange={setH} />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-ui text-label font-semibold text-fg-2">{t("add.year")}</span>
          <Input inputMode="numeric" maxLength={4} value={year} onChange={e => setYear(e.target.value.replace(/\D/g, ""))} placeholder={String(thisYear)} className="h-12 max-w-[160px] text-body" />
        </label>
        <Group label={t("add.series_price")}>
          <span className="relative basis-full">
            <Input inputMode="decimal" value={priceMode === "price" ? price : ""} aria-label={t("add.price")}
              onChange={e => { setPrice(typedDecimal(e.target.value, locale)); setPriceMode("price"); setPriceWarn(null); }}
              placeholder={t("add.price_type")} className="h-12 pr-12 text-body" />
            <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-ui text-body font-semibold text-fg-3">{currency === "CZK" ? "Kč" : currency}</span>
          </span>
          <BigChip small on={priceMode === "ask"} onClick={() => { setPriceMode("ask"); setPriceWarn(null); }}>{t("add.on_request")}</BigChip>
          <BigChip small on={priceMode === "nfs"} onClick={() => { setPriceMode("nfs"); setPriceWarn(null); }}>{t("add.not_for_sale")}</BigChip>
          {priceMode === "price" && slipNote}
        </Group>
        <div className="flex flex-col gap-2">
          <Button type="submit" variant="primary" disabled={busy || uploading} className="am-press h-14 w-full text-body font-bold">
            {busy ? t("common.one_moment") : uploading ? t("add.uploading") : tn("add.series_save", photos.length)}
          </Button>
          <Button variant="ghost" disabled={busy || uploading} onClick={() => splitPhotos()}>{t("add.series_later")}</Button>
          <Button variant="ghost" onClick={() => setSeriesOpen(false)}>{t("add.back")}</Button>
        </div>
      </form>
    );
  } else if (step === "photos") {
    body = (
      <Screen title={finishId ? t("add.photo_add") : t("add.no_camera")} hint={t("add.no_camera_hint")}
        primary={<Button variant="primary" size="md" disabled={!photos.length || uploading || busy}
          onClick={() => (work ? savePhotosOnly() : saveDraft())}>{uploading ? t("add.uploading") : t("add.continue")} <ArrowRight size={16} aria-hidden /></Button>}
        secondary={!photos.length ? <Button variant="ghost" onClick={skip}>{t("add.no_photo")}</Button> : null}>
        {!finishId && !work && kind === null && photos.length >= 2 && (
          <div className="am-rise flex flex-col gap-2.5 rounded-card border-outline border-ink bg-mango-soft p-4" role="group" aria-label={tn("add.split_q", photos.length)}>
            <b className="font-ui text-body font-bold">{tn("add.split_q", photos.length)}</b>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setKind("one")}
                className="am-press flex min-h-14 flex-col items-start justify-center rounded-control border-outline border-ink bg-surface px-3 py-2 text-left">
                <span className="font-ui text-label font-bold">{t("add.split_one")}</span>
                <span className="font-ui text-caption text-fg-2">{t("add.split_one_sub")}</span>
              </button>
              <button type="button" onClick={() => { setSeriesOpen(true); setTitles(photos.map(() => "")); }} disabled={busy}
                className="am-press flex min-h-14 flex-col items-start justify-center rounded-control border-outline border-ink bg-surface px-3 py-2 text-left disabled:opacity-60">
                <span className="font-ui text-label font-bold">{tn("add.split_many", photos.length)}</span>
                <span className="font-ui text-caption text-fg-2">{t("add.split_many_sub")}</span>
              </button>
            </div>
          </div>
        )}
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p, i) => (
              <div key={p.key} className="relative">
                <ImageThumb src={p.preview} main={i === 0} pending={!p.url && !p.failed} onRemove={() => removePhoto(p.key)} />
                {i > 0 && p.url && (
                  <button type="button" onClick={() => makeCover(p.key)}
                    className="absolute bottom-1.5 left-1.5 rounded-chip bg-surface px-1.5 py-0.5 font-ui text-caption font-semibold text-fg-2 hover:text-fg">
                    {t("add.make_cover")}
                  </button>
                )}
                {p.failed && <span className="absolute inset-x-1.5 top-1.5 rounded-chip bg-surface px-1.5 font-ui text-caption text-bad">{t("add.failed")}</span>}
              </div>
            ))}
          </div>
        )}
        {photos.length < MAX_IMAGES && canCam && camOk !== false && !fine && (
          <button type="button" onClick={() => setCam(true)}
            className="am-press flex h-16 w-full items-center justify-center gap-3 rounded-card border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-2">
            <CameraIcon size={22} aria-hidden /> {t("add.take_photo")}
          </button>
        )}
        {photos.length < MAX_IMAGES && <Dropzone onFiles={addPhotos} remaining={MAX_IMAGES - photos.length} />}
      </Screen>
    );
  }

  if (step === "size") {
    // Objects (a vase, a set of bowls) stand on a shelf: round ones have a
    // diameter, and a weight matters to whoever carries or displays them.
    const obj = isObject({ medium, art_type: artType }) || round || !!num(kg) || (num(setOf) ?? 0) > 1;
    const sizeOk = round ? !!num(w) && !!num(h) : !!num(w) && !!num(h);
    const objFields = obj ? { diameter_cm: round ? num(w) : null, weight_kg: num(kg), set_of: (num(setOf) ?? 0) > 1 ? num(setOf) : null } : {};
    body = (
      <Screen title={obj ? t("add.size_obj") : t("add.size")} hint={obj ? t("add.size_obj_hint") : t("add.size_hint")}
        onSubmit={() => sizeOk && answer(round
          ? { width_cm: num(w), height_cm: num(h), depth_cm: num(w), ...objFields }
          : { width_cm: num(w), height_cm: num(h), depth_cm: num(d), ...objFields })()}
        primary={<Button type="submit" variant="primary" disabled={!sizeOk || busy}>{t("add.next")} <ArrowRight size={16} aria-hidden /></Button>}
        secondary={<Button variant="ghost" onClick={skip}>{t("add.later")}</Button>}>
        {obj && (
          <div className="flex flex-wrap gap-2">
            <BigChip small on={!round} onClick={() => setRound(false)}>{t("add.shape_box")}</BigChip>
            <BigChip small on={round} onClick={() => setRound(true)}>{t("add.shape_round")}</BigChip>
          </div>
        )}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <Measure label={round ? t("add.diameter") : t("add.width")} value={w} onChange={setW} />
          <span aria-hidden className="pb-3 font-ui text-body text-fg-3">×</span>
          <Measure label={t("add.height")} value={h} onChange={setH} />
        </div>
        {!round && <div className="max-w-[calc(50%-1rem)]"><Measure label={t("add.depth")} value={d} onChange={setD} /></div>}
        {obj && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg-2">{t("add.weight")}</span>
              <span className="relative">
                <Input inputMode="decimal" value={kg} onChange={e => setKg(typedDecimal(e.target.value, locale))} placeholder="1,2" className="h-12 pr-10 text-body" />
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-body text-fg-3">kg</span>
              </span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-ui text-label font-semibold text-fg-2">{t("add.set_of")}</span>
              <span className="relative">
                <Input inputMode="numeric" value={setOf} maxLength={3} onChange={e => setSetOf(e.target.value.replace(/\D/g, ""))} placeholder="1" className="h-12 pr-10 text-body" />
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-body text-fg-3">{t("add.pcs")}</span>
              </span>
            </label>
          </div>
        )}
        {recentSizes.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-ui text-label font-semibold text-fg-2">{t("add.size_recent")}</span>
            <div className="flex flex-wrap gap-2">
              {recentSizes.map(([a, b, c]) => {
                const on = num(w) === a && num(h) === b && (num(d) ?? 0) === (c || 0);
                const show = (x: number) => (locale === "cs" ? String(x).replace(".", ",") : String(x));
                return <BigChip key={`${a}-${b}-${c}`} small on={on} onClick={() => { setW(typedDecimal(String(a), locale)); setH(typedDecimal(String(b), locale)); setD(c ? typedDecimal(String(c), locale) : ""); }}>{[a, b, c].filter(Boolean).map(x => show(x as number)).join(" × ")} cm</BigChip>;
              })}
            </div>
          </div>
        )}
        {/* Paper sizes in one tap for drawings and prints. */}
        {(artType === "print" || medium === t("add.m_drawing") || medium === t("add.m_ink") || medium === t("add.m_watercolour")) && (
          <div className="flex flex-wrap gap-2">
            {([["A5", 14.8, 21], ["A4", 21, 29.7], ["A3", 29.7, 42], ["A2", 42, 59.4]] as const).map(([name, a, b]) => (
              <BigChip key={name} small on={num(w) === a && num(h) === b} onClick={() => { setW(typedDecimal(String(a), locale)); setH(typedDecimal(String(b), locale)); }}>{name}</BigChip>
            ))}
          </div>
        )}
        {Math.max(num(w) ?? 0, num(h) ?? 0, num(d) ?? 0) > 500 && (
          <p role="status" className="font-ui text-body-sm font-semibold text-bad">{t("add.size_big")}</p>
        )}
      </Screen>
    );
  }

  if (step === "price") {
    body = (
      <Screen title={t("add.for_sale")} hint={t("add.for_sale_hint")}
        onSubmit={() => num(price) != null && !priceSlip(price) && answer({ price: num(price), currency, status: "available", sale_method: "direct" })()}
        primary={<Button type="submit" variant="primary" disabled={num(price) == null || busy}>{t("add.continue")} <ArrowRight size={16} aria-hidden /></Button>}
        secondary={<>
          <Button variant="ghost" onClick={answer({ sale_method: "price_on_request", price: null, status: "available" })}>{t("add.on_request")}</Button>
          <Button variant="ghost" onClick={answer({ sale_method: "not_for_sale", price: null })}>{t("add.not_for_sale")}</Button>
          <Button variant="ghost" onClick={skip}>{t("add.dont_know")}</Button>
        </>}>
        <div className="flex gap-2">
          <Input inputMode="decimal" value={price} onChange={e => { setPrice(typedDecimal(e.target.value, locale)); setPriceWarn(null); }} placeholder={t("add.price_label")} aria-label={t("add.price_label")} className="h-12 flex-1 text-body" />
          <Select value={currency} onChange={e => setCurrency(e.target.value)} aria-label={t("add.currency")} className="h-12 w-28">
            {Array.from(new Set([currency, ...CURRENCIES])).map(c => <option key={c}>{c}</option>)}
          </Select>
        </div>
        {slipNote}
      </Screen>
    );
  }

  if (step === "done" && work) {
    const need = missingForWall(work);
    const ready = wallReady(work);
    body = (
      <div className="flex flex-col items-center gap-6 text-center">
        <div className="relative">
          {first && <Burst spread={2.1} />}
          <div className="relative grid h-56 w-56 place-items-center overflow-hidden rounded-card border-outline border-ink bg-sunken shadow-hard-2 animate-pop">
            {work.images[0]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img loading="lazy" decoding="async" src={work.images[0]} alt="" className="h-full w-full object-contain p-3" />
              : <span className="font-display text-h2 text-fg-3">{work.title.slice(0, 1)}</span>}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-h1 leading-tight text-fg">{finishId ? t("add.all_set") : first ? t("add.first_in") : t("add.in_studio", { title: work.title })}</h1>
          <p className="mx-auto max-w-sm font-ui text-body text-fg-2">
            {ready
              ? t("add.ready_line")
              : need.length
                ? t("add.need_line", { need: needText(need, t, locale) })
                : t("add.more_later")}
          </p>
          {/* What is public, said once at the moment it becomes public. */}
          {!finishId && (
            <p className="mx-auto flex max-w-sm items-start gap-2 rounded-card bg-sunken px-3 py-2 text-left font-ui text-body-sm text-fg-2">
              <Globe size={16} aria-hidden className="mt-0.5 shrink-0" /> <span>{first ? t("add.public_first") : t("add.public_line")}</span>
            </p>
          )}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          {ready && <ButtonLink variant="primary" href={`/dashboard/places?work=${work.id}`}>{t("add.find_place")} <ArrowRight size={16} aria-hidden /></ButtonLink>}
          <ButtonLink variant={ready ? "secondary" : "primary"} href={`/dashboard/artworks/${work.id}`}>{t("add.see_work")}</ButtonLink>
          {!finishId && (
            <Button variant="ghost" onClick={() => window.location.assign("/dashboard/artworks/new")}>{t("add.another")}</Button>
          )}
        </div>
      </div>
    );
  }

  const closeHref = work ? `/dashboard/artworks/${work.id}` : "/dashboard/works";

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--shell-header)-4rem-var(--tabbar-space,0px))] w-full max-w-[560px] flex-col gap-8">
      <div className="flex items-center gap-3">
        <button type="button" onClick={back} disabled={idx <= 0 || step === "done"}
          aria-label={t("add.back")} className="grid h-9 w-9 shrink-0 place-items-center rounded-control border-hair border-line bg-surface text-fg-2 transition-colors hover:border-ink hover:text-fg disabled:invisible">
          <ArrowLeft size={17} aria-hidden />
        </button>
        <div className="flex flex-1 gap-1" role="progressbar" aria-label={t("add.progress")} aria-valuemin={0} aria-valuemax={questions} aria-valuenow={Math.min(idx, questions)}>
          {Array.from({ length: questions }).map((_, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-pill transition-colors duration-base", i < idx || step === "done" ? "bg-ink" : i === idx ? "bg-mango" : "bg-line")} />
          ))}
        </div>
        <Link href={closeHref} aria-label={work ? t("add.close_saved") : t("add.close")} title={work ? t("add.saved_title") : undefined}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-control border-hair border-line bg-surface text-fg-2 transition-colors hover:border-ink hover:text-fg">
          {step === "done" ? <Check size={17} aria-hidden /> : <X size={17} aria-hidden />}
        </Link>
      </div>

      {error && <Alert tone="bad">{error}</Alert>}

      <div key={step} className="flex flex-1 flex-col animate-drop-in">{body}</div>

      {work && step !== "done" && step !== "title" && (
        <p className="text-center font-ui text-caption text-fg-3">{t("add.saved_note")}</p>
      )}
    </div>
  );
}

// ── Pieces ──────────────────────────────────────────────────────────
function Screen({ title, hint, children, primary, secondary, onSubmit }: {
  title: string; hint?: string; children?: React.ReactNode; primary?: React.ReactNode; secondary?: React.ReactNode; onSubmit?: () => void;
}) {
  return (
    <form className="flex flex-col gap-6" onSubmit={e => { e.preventDefault(); onSubmit?.(); }}>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-h1 leading-tight text-fg">{title}</h1>
        {hint && <p className="font-ui text-body text-fg-2">{hint}</p>}
      </div>
      {children && <div className="flex flex-col gap-3">{children}</div>}
      {(primary || secondary) && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1 sm:mr-auto">{secondary}</div>
          {primary && <div className="flex flex-col sm:block [&>button]:w-full sm:[&>button]:w-auto">{primary}</div>}
        </div>
      )}
    </form>
  );
}

function Options({ options }: { options: { label: string; onPick: () => void }[] }) {
  return (
    <div className="flex flex-col gap-2">
      {options.map(o => (
        <button key={o.label} type="button" onClick={o.onPick}
          className="flex h-14 items-center justify-between rounded-card border-hair border-line bg-surface px-4 text-left font-ui text-body font-semibold text-fg transition hover:border-ink hover:shadow-hard-2 focus-visible:border-ink focus-visible:shadow-hard-2 focus-visible:outline-none">
          {o.label} <ArrowRight size={16} aria-hidden className="text-fg-3" />
        </button>
      ))}
    </div>
  );
}

function Measure({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const { locale } = useT();
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-ui text-label font-semibold text-fg">{label}</span>
      <span className="relative">
        <Input inputMode="decimal" value={value} onChange={e => onChange(typedDecimal(e.target.value, locale))} className="h-12 pr-10 text-body" />
        <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-ui text-body-sm text-fg-3">cm</span>
      </span>
    </label>
  );
}

function Group({ label, tag, children }: { label: string; tag?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center gap-2 font-ui text-label font-semibold text-fg-2">
        {label}{tag && <span className="rounded-pill bg-sunken px-2 py-0.5 font-ui text-caption font-semibold text-fg-2">{tag}</span>}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function BigChip({ on, onClick, children, small }: { on: boolean; onClick: () => void; children: React.ReactNode; small?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn("am-press rounded-pill border-hair font-ui font-semibold transition-colors duration-fast",
        small ? "h-11 px-4 text-body-sm" : "h-12 px-5 text-body",
        on ? "border-ink bg-ink text-surface" : "border-line-strong bg-surface text-fg hover:border-ink")}>
      {children}
    </button>
  );
}

// ── Camera (W1): full screen, the work in the frame, one big shutter ──
function Camera({ photos, onShot, onPick, onFail, onNext, busy, onClose }: {
  photos: Photo[]; onShot: (f: File) => void; onPick: (f: FileList | null) => void; onFail: () => void;
  onNext: () => void; busy: boolean; onClose: () => void;
}) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"whole" | "detail" | "wall">("whole");
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    if (!navigator.mediaDevices?.getUserMedia) { onFail(); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1920 } }, audio: false })
      .then(s => { if (gone) { s.getTracks().forEach(x => x.stop()); return; } stream = s; if (video.current) video.current.srcObject = s; })
      .catch(() => onFail());
    return () => { gone = true; stream?.getTracks().forEach(x => x.stop()); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function shoot() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    setFlash(true); setTimeout(() => setFlash(false), 160);
    c.toBlob(b => b && onShot(new File([b], `${mode}-${Date.now()}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.92);
    if (mode === "whole") setMode("detail");
  }

  const last = photos[photos.length - 1];
  return (
    <div className="fixed inset-0 z-modal flex flex-col bg-[#141414] text-white">
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} autoPlay playsInline muted className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden className={cn("pointer-events-none absolute inset-0 bg-white transition-opacity duration-150", flash ? "opacity-80" : "opacity-0")} />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label={t("add.close")} className="am-press grid h-10 w-10 place-items-center rounded-pill bg-black/40"><X size={20} aria-hidden /></button>
          <div className="flex min-w-0 gap-1.5 overflow-x-auto" role="radiogroup">
            {(["whole", "detail", "wall"] as const).map(m => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                className={cn("am-press h-10 whitespace-nowrap rounded-pill px-3 font-ui text-label font-bold", mode === m ? "bg-mango text-on-mango" : "bg-black/40 text-white")}>
                {t(m === "whole" ? "add.whole" : m === "detail" ? "add.detail" : "add.wall")}
              </button>
            ))}
          </div>
          <span className="w-10" />
        </div>
        <p className="absolute inset-x-4 bottom-4 rounded-pill bg-black/50 px-4 py-2 text-center font-ui text-body-sm font-semibold">{t("add.point")}</p>
      </div>
      <div className="grid grid-cols-3 items-center px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6">
        <span className="flex items-center gap-2">
          {last && (
            <span className="relative h-14 w-14 overflow-hidden border-2 border-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={last.preview} alt="" className="h-full w-full object-contain" />
              <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-pill bg-mango px-1 font-ui text-caption font-bold text-on-mango">{photos.length}</span>
            </span>
          )}
        </span>
        <button type="button" onClick={shoot} aria-label={t("add.shutter")} disabled={photos.length >= MAX_IMAGES}
          className="am-press mx-auto grid h-20 w-20 place-items-center rounded-pill border-4 border-white/50 disabled:opacity-40">
          <span className="h-[60px] w-[60px] rounded-pill bg-white" />
        </button>
        <span className="flex justify-end">
          {photos.length > 0
            ? <button type="button" onClick={onNext} disabled={busy} className="am-press h-12 rounded-pill bg-mango px-5 font-ui text-body font-bold text-on-mango disabled:opacity-60">{busy ? t("add.uploading") : t("add.next")}</button>
            : <button type="button" onClick={() => file.current?.click()} className="am-press h-12 px-2 font-ui text-body font-semibold">{t("add.library")}</button>}
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => onPick(e.target.files)} />
        </span>
      </div>
    </div>
  );
}
