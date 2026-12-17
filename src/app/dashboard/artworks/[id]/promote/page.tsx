"use client";
// Promote: a work's journey out in the world. Told as a story (Journey) or
// as a few quiet numbers (Numbers): where the artist showed it, how often
// people came to it, and who asked. No charts to study, no generated posts.
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Camera, Instagram, MapPin, Plus } from "lucide-react";
import { Button, Segmented, Sheet, Skeleton, Switch, cn } from "@/components/ui";
import { QrCode } from "@/components/labels/QrCode";
import { AddPromotion } from "@/components/promote/AddPromotion";
import { useJourney } from "@/components/journey/JourneyProvider";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { useT } from "@/lib/i18n";
import { asDate } from "@/lib/dates";
import { prepareImage, IMAGE_CACHE_SECONDS } from "@/lib/image";
import { type JourneyData, type Promotion, type Step, buildSteps, kindKey, lastWeeks, loadJourney, promoQrUrl, promoUrl, totals } from "@/lib/promote";

type Work = { id: string; user_id: string; title: string; images: string[] | null; created_at: string; show_journey: boolean | null };
type Kept = { work: Work; d: JourneyData; username: string | null } | null;

const VIEW_KEY = "am_promote_view";

export default function PromotePage() {
  const { id } = useParams<{ id: string }>();
  const { t, tn, locale } = useT();
  const { toast, later } = useJourney();
  const [data, setData] = useKept<Kept>(`promote:${id}`, null);
  const [failed, setFailed] = useState(false);
  const [view, setViewState] = useState<"journey" | "numbers">(() => {
    try { return localStorage.getItem(VIEW_KEY) === "numbers" ? "numbers" : "journey"; } catch { return "journey"; }
  });
  const setView = (v: "journey" | "numbers") => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* fine */ } };
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Promotion | null>(null);
  const [photoFor, setPhotoFor] = useState<Promotion | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const refresh = useRefresh(`promote:${id}`, async () => {
    const sb = createClient();
    const { data: w } = await sb.from("artworks").select("id,user_id,title,images,created_at,show_journey").eq("id", id).single();
    if (!w) { setFailed(true); return; }
    const [d, p] = await Promise.all([
      loadJourney(sb, id),
      sb.from("profiles").select("username").eq("id", w.user_id).single(),
    ]);
    setData({ work: w as Work, d, username: p.data?.username || null });
  });

  const steps = useMemo(() => (data ? buildSteps(data.d, data.work.created_at) : []), [data]);
  const sum = data ? totals(data.d) : { seen: 0, asks: 0, buy: 0 };
  const ask = data?.d.asks.find(a => Date.now() - new Date(a.at).getTime() < 60 * 864e5) || null;
  const askPromo = ask?.via ? data?.d.promos.find(p => p.code === ask.via) : null;
  const day = (d: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
    asDate(d).toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB", opts);

  if (failed) return <p className="py-10 text-center font-ui text-body text-fg-2">{t("common.load_failed")}</p>;
  if (!data) return (
    <div className="flex flex-col gap-4 pt-2">
      <Skeleton className="h-20 w-full rounded-card" /><Skeleton className="h-12 w-full rounded-card" /><Skeleton className="h-64 w-full rounded-card" />
    </div>
  );

  const { work, d } = data;
  const cover = work.images?.[0];
  const name = (n: string | null) => n || t("pr.someone");
  const headline = sum.seen === 0 ? t("pr.h_none")
    : sum.buy ? t("pr.h_seen_buy", { n: sum.seen.toLocaleString(locale === "cs" ? "cs-CZ" : "en-GB") })
    : tn("pr.h_seen", sum.seen);
  const onlyStart = steps.length <= 1;

  function patch(fn: (d: JourneyData) => JourneyData) { setData(k => (k ? { ...k, d: fn(k.d) } : k)); }

  async function togglePublic(on: boolean) {
    setData(k => (k ? { ...k, work: { ...k.work, show_journey: on } } : k));
    const { error } = await createClient().from("artworks").update({ show_journey: on }).eq("id", id);
    if (error) { setData(k => (k ? { ...k, work: { ...k.work, show_journey: !on } } : k)); toast({ title: t("pr.sql_needed") }); }
  }

  async function uploadPhoto(p: Promotion, f: File) {
    const sb = createClient();
    try {
      const img = await prepareImage(f);
      const path = `artworks/${work.user_id}/promo-${Date.now()}.${img.name.split(".").pop()}`;
      const { data: up } = await sb.storage.from("avatars").upload(path, img, { upsert: true, contentType: img.type, cacheControl: IMAGE_CACHE_SECONDS });
      if (!up) throw new Error("upload");
      const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      await sb.from("promotions").update({ photo_url: url }).eq("id", p.id);
      patch(x => ({ ...x, promos: x.promos.map(q => (q.id === p.id ? { ...q, photo_url: url } : q)) }));
    } catch { toast({ title: t("common.try_again") }); }
  }

  function remove(p: Promotion) {
    setOpen(null);
    patch(x => ({ ...x, promos: x.promos.filter(q => q.id !== p.id) }));
    later({ title: t("pr.removed"),
      commit: async () => { await createClient().from("promotions").delete().eq("id", p.id); },
      undo: () => patch(x => ({ ...x, promos: [p, ...x.promos].sort((a, b) => (a.happened_on < b.happened_on ? 1 : -1)) })) });
  }

  return (
    <div className="flex flex-col gap-5 pb-[calc(96px+var(--tabbar-space,0px))]">
      <div className="flex items-center gap-3.5">
        <Link href={`/dashboard/artworks/${id}`} className="am-press shrink-0" aria-label={work.title}>
          {cover
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={cover} alt="" className="h-[76px] w-[76px] border-outline border-ink object-contain" />
            : <span className="block h-[76px] w-[76px] rounded-card border-outline border-ink bg-sunken" />}
        </Link>
        <div className="min-w-0">
          <p className="truncate font-ui text-body-sm text-fg-2">{t("pr.eyebrow", { title: work.title })}</p>
          <h1 className="font-display text-[32px] font-extrabold leading-[0.95] text-fg">{headline}</h1>
        </div>
      </div>

      <Segmented label={t("pr.view")} value={view} onChange={setView} className="grid w-full grid-cols-2"
        options={[{ value: "journey", label: t("pr.journey") }, { value: "numbers", label: t("pr.numbers") }]} />

      {ask && (
        <div className="flex items-center gap-3 rounded-card border-outline border-ink bg-mango-soft py-3 pl-4 pr-3">
          <p className="flex-1 font-ui text-body-sm text-fg">
            <b className="font-semibold">{t(ask.buy ? "pr.ask_buy" : "pr.ask_q", { name: name(ask.name) })}</b>
            {askPromo && <> {t("pr.ask_after", { what: t(kindKey(askPromo.kind)).toLowerCase() })}</>}
          </p>
          <Link href={`/dashboard/inbox?c=${ask.id}`} className="am-press inline-flex h-11 shrink-0 items-center rounded-control border-outline border-ink bg-mango px-4 font-ui text-label font-bold text-on-mango shadow-hard-1">
            {t("pr.answer")}
          </Link>
        </div>
      )}

      {view === "journey" ? (
        <section className="flex flex-col">
          <h2 className="mb-3.5 font-display text-h3 font-extrabold text-fg">{t("pr.journey_title")}</h2>
          {onlyStart && (
            <div className="mb-5 flex flex-col gap-3 rounded-card border-hair border-line bg-surface p-4">
              <p className="font-ui text-body text-fg">{t("pr.empty", { title: work.title })}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/dashboard/places?work=${id}`} className="am-press inline-flex h-11 items-center gap-2 rounded-control border-outline border-ink bg-surface px-4 font-ui text-label font-bold text-fg">
                  <MapPin size={16} aria-hidden /> {t("pr.find_wall")}
                </Link>
                <button type="button" onClick={() => setAdding(true)} className="am-press inline-flex h-11 items-center gap-2 rounded-control border-outline border-ink bg-surface px-4 font-ui text-label font-bold text-fg">
                  <Plus size={16} aria-hidden /> {t("pr.add_first")}
                </button>
              </div>
            </div>
          )}
          <ol className="flex flex-col">
            {steps.map((s, i) => (
              <StepRow key={s.type === "promo" ? s.promo.id : s.type === "wall" ? s.label.id : "start"} step={s} last={i === steps.length - 1}
                day={day} igNote={s.type === "promo" && (s.promo.kind === "instagram" || s.promo.kind === "story") && steps.findIndex(x => x.type === "promo" && (x.promo.kind === "instagram" || x.promo.kind === "story")) === i}
                onOpen={p => setOpen(p)} onAddPhoto={p => { setPhotoFor(p); file.current?.click(); }} />
            ))}
          </ol>
          {!onlyStart && (
            <div className="mt-1 flex items-center gap-3 rounded-card border-hair border-line bg-surface px-4 py-3">
              <span className="flex-1">
                <span className="block font-ui text-body-sm font-semibold text-fg">{t("pr.public")}</span>
                {data.username
                  ? <a href={`/${data.username}/${id}`} target="_blank" rel="noopener" className="font-ui text-caption text-fg-2 underline underline-offset-2">{t("pr.public_sub")}</a>
                  : <span className="font-ui text-caption text-fg-2">{t("pr.public_sub_plain")}</span>}
              </span>
              <Switch checked={!!work.show_journey} onChange={togglePublic} label={t("pr.public")} />
            </div>
          )}
        </section>
      ) : (
        <Numbers d={d} seen={sum.seen} asks={sum.asks} buy={sum.buy} day={day} />
      )}

      <input ref={file} type="file" accept="image/*" className="hidden" onChange={e => {
        const f = e.target.files?.[0]; if (f && photoFor) uploadPhoto(photoFor, f); setPhotoFor(null); e.target.value = "";
      }} />

      <div className="fixed inset-x-0 z-nav mx-auto max-w-[640px] border-t-hair border-line bg-page px-4 pb-3 pt-3 lg:left-[var(--shell-rail)]"
        style={{ bottom: "var(--tabbar-space, 0px)" }}>
        <button type="button" onClick={() => setAdding(true)}
          className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-control font-bold text-on-mango shadow-hard-2">
          <Plus size={18} aria-hidden /> {t("pr.add_cta")}
        </button>
      </div>

      <AddPromotion open={adding} onClose={() => setAdding(false)} work={{ id, user_id: work.user_id }}
        onAdded={p => { patch(x => ({ ...x, promos: [p, ...x.promos] })); refresh().catch(() => {}); }} />

      {/* One thing you did: its photo big, its link and QR, remove. */}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? t(kindKey(open.kind)) : ""}
        description={open ? [day(open.happened_on, { day: "numeric", month: "long", year: "numeric" }), open.place].filter(Boolean).join(" · ") : undefined}>
        {open && (
          <div className="flex flex-col gap-4">
            {open.photo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={open.photo_url} alt="" className="max-h-[50dvh] w-full rounded-card border-hair border-line object-contain" />
            )}
            <div className="flex items-center gap-4 rounded-card border-hair border-line bg-surface p-3">
              <div className="w-24 shrink-0"><QrCode value={promoQrUrl(open.code)} className="h-auto w-full" /></div>
              <div className="min-w-0 flex-1">
                <p className="break-all font-ui text-body-sm font-semibold text-fg">{promoUrl(open.code).replace(/^https?:\/\//, "")}</p>
                <p className="mt-1 font-ui text-caption text-fg-2">{t("pr.add.done_hint")}</p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <Button variant="primary" className="am-press flex-1" onClick={async () => { await navigator.clipboard?.writeText(promoUrl(open.code)).catch(() => {}); toast({ title: t("aw.copied") }); }}>{t("pr.add.copy")}</Button>
              {!open.photo_url && <Button variant="secondary" className="am-press" onClick={() => { const p = open; setOpen(null); setPhotoFor(p); file.current?.click(); }}><Camera size={16} aria-hidden /> {t("pr.photo")}</Button>}
            </div>
            <button type="button" onClick={() => remove(open)} className="am-press self-center py-2 font-ui text-label font-semibold text-bad">{t("pr.remove")}</button>
          </div>
        )}
      </Sheet>
    </div>
  );

  function StepRow({ step: s, last, day, igNote, onOpen, onAddPhoto }: {
    step: Step; last: boolean; day: (d: string) => string; igNote: boolean;
    onOpen: (p: Promotion) => void; onAddPhoto: (p: Promotion) => void;
  }) {
    const node = s.type === "promo"
      ? s.promo.photo_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <button type="button" onClick={() => onOpen(s.promo)} className="am-press"><img src={s.promo.photo_url} alt="" className="h-14 w-14 rounded-card border-outline border-ink object-cover" /></button>
        : s.promo.kind === "instagram" || s.promo.kind === "story"
          ? <button type="button" onClick={() => onOpen(s.promo)} className="am-press grid h-14 w-14 place-items-center rounded-pill bg-ink text-white" aria-label={t(kindKey(s.promo.kind))}><Instagram size={24} aria-hidden /></button>
          : <button type="button" onClick={() => onAddPhoto(s.promo)} aria-label={t("pr.photo")} className="am-press grid h-14 w-14 place-items-center rounded-card border-[1.5px] border-dashed border-line-strong bg-page text-fg-2"><Plus size={20} aria-hidden /></button>
      : s.type === "wall"
        ? <span className="grid h-14 w-14 place-items-center rounded-card border-outline border-ink bg-surface text-fg"><MapPin size={22} aria-hidden /></span>
        : <span className="grid h-14 w-14 place-items-center"><span className="h-[18px] w-[18px] rounded-pill border-2 border-ink bg-mango" /></span>;

    let when = "", title = "", result = "";
    if (s.type === "promo") {
      const p = s.promo;
      when = day(p.happened_on) + (p.source === "share" ? ` · ${t("pr.shared")}` : "");
      title = p.place ? t("pr.at", { what: t(`pr.step.${p.kind}` as const), place: p.place }) : t(`pr.step.${p.kind}` as const);
      const asks = s.asks.map(a => t(a.buy ? "pr.r_buy" : "pr.r_ask", { name: name(a.name) })).join(" ");
      result = s.seen ? [tn("pr.r_opened", s.seen), asks].filter(Boolean).join(" ")
        : Date.now() - new Date(p.created_at).getTime() < 2 * 864e5 ? t("pr.r_new") : t("pr.r_none");
    } else if (s.type === "wall") {
      when = t("pr.since", { date: day(s.date) });
      title = t("pr.wall", { place: s.label.place_name || t("pr.a_place") });
      result = s.seen ? tn("pr.r_scanned", s.seen) : t("pr.r_label_none");
    } else {
      when = day(s.date);
      title = t("pr.start");
      result = t("pr.start_sub");
    }
    const body = (
      <>
        <span className="block font-ui text-caption text-fg-3">{when}</span>
        <span className="block font-ui text-body font-semibold leading-tight text-fg">{title}</span>
        <span className="mt-0.5 block font-ui text-body-sm text-fg-2">{result}</span>
      </>
    );
    return (
      <li className="flex gap-3.5">
        <div className="flex w-14 shrink-0 flex-col items-center">{node}{!last && <span className="min-h-3.5 w-0.5 flex-1 bg-line" />}</div>
        <div className="min-w-0 flex-1 pb-[18px] pt-1">
          {s.type === "promo"
            ? <button type="button" onClick={() => onOpen(s.promo)} className="am-press w-full text-left">{body}</button>
            : s.type === "wall"
              ? <Link href={`/dashboard/labels`} className="am-press block">{body}</Link>
              : body}
          {igNote && <span className="mt-1 block font-ui text-caption text-fg-3">{t("pr.ig_soon")}</span>}
        </div>
      </li>
    );
  }
}

function Numbers({ d, seen, asks, buy, day }: { d: JourneyData; seen: number; asks: number; buy: number; day: (s: string) => string }) {
  const { t } = useT();
  const weeks = lastWeeks(6).map(w => ({ w, n: d.weeks[w] || 0 }));
  const max = Math.max(1, ...weeks.map(x => x.n));
  const top = weeks.reduce((a, b) => (b.n > a.n ? b : a), weeks[0]);
  const rows = [
    ...d.promos.map(p => ({ k: p.id, name: p.place ? t("pr.at", { what: t(`pr.step.${p.kind}` as const), place: p.place }) : t(`pr.step.${p.kind}` as const), n: d.visits[p.id] || 0 })),
    ...d.labels.map(l => ({ k: l.id, name: t("pr.wall_label", { place: l.place_name || t("pr.a_place") }), n: d.scans[l.id] || 0 })),
  ].sort((a, b) => b.n - a.n);
  return (
    <section className="flex flex-col gap-6">
      <div className="grid grid-cols-3 border-y-hair border-line">
        {[[seen, t("pr.n_visits")], [buy, t("pr.n_buy")], [asks, t("pr.n_asks")]].map(([n, l], i) => (
          <div key={i} className={cn("py-3.5", i > 0 && "border-l-hair border-line pl-3.5")}>
            <p className="font-display text-[40px] font-extrabold leading-none text-fg">{n}</p>
            <p className="mt-0.5 font-ui text-caption text-fg-2">{l}</p>
          </div>
        ))}
      </div>
      {/* No bars when there is nothing to draw: an empty chart says nothing. */}
      {weeks.some(x => x.n) ? (
      <div className="flex flex-col gap-2.5">
          <p className="font-ui text-body-sm font-bold text-fg">{t("pr.n_weeks")}</p>
          <div className="grid h-24 grid-cols-6 items-end gap-3.5" aria-hidden>
            {weeks.map(x => (
              <div key={x.w} className={cn("rounded-[4px]", x.n && x === top ? "border-outline border-ink bg-mango" : "bg-ink")}
                style={{ height: `${Math.max(4, Math.round((x.n / max) * 96))}px`, opacity: x.n ? 1 : 0.15 }} />
            ))}
          </div>
          <div className="grid grid-cols-6 gap-3.5">
            {weeks.map(x => <span key={x.w} className="font-ui text-[11px] text-fg-3">{day(x.w)}</span>)}
          </div>
          <p className="sr-only">{weeks.map(x => `${day(x.w)}: ${x.n}`).join(", ")}</p>
        </div>
      ) : <p className="font-ui text-body-sm text-fg-2">{t("pr.n_weeks_none")}</p>}
      {rows.length > 0 && (
        <div className="flex flex-col">
          <p className="mb-1 font-ui text-body-sm font-bold text-fg">{t("pr.n_from")}</p>
          {rows.map(r => (
            <div key={r.k} className="flex justify-between gap-3 border-b-hair border-line py-3 font-ui text-body-sm text-fg">
              <span className="min-w-0 truncate">{r.name}</span><b className="font-semibold tabular-nums">{r.n || "–"}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
