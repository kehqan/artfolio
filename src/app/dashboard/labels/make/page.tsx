"use client";
// Make (or change) wall labels.
//   ?deal=<id>      every work in a deal, place and dates filled in
//   ?project=<id>   every work in a curator's project
//   ?walls=1        every work on a venue's walls now
//   ?work=<id>      one work, anywhere (a studio show, a collector's home)
//   ?ids=a,b        change labels that already exist (the QR codes stay the same)
//
// One set of choices for all the works; each work can have its own note.
// The preview is the real print, in millimetres.
import { localDay } from "@/lib/dates";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Lock, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, ButtonLink, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, Switch, cn } from "@/components/ui";
import { WallLabelArt } from "@/components/labels/WallLabelArt";
import {
  DEFAULT_SHOW, DESIGNS, SALES, SIZES,
  type LabelDesign, type LabelLanguage, type LabelPlace, type LabelSales, type LabelShow, type LabelSize, type LabelWork, type WallLabel,
  isSold, loadLabels, loadWorks, placeFromDeal, salesFor,
} from "@/lib/labels";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

const RANK: Record<LabelSales, number> = { off: 0, ask: 1, price: 2 };

type Item = { work: LabelWork; label?: WallLabel; deal_id: string | null; project_id: string | null; place_profile: string | null; note: string };

export default function MakeLabelsPage() {
  return <Suspense fallback={<Skeleton className="h-96 w-full rounded-card" />}><Maker /></Suspense>;
}

function Maker() {
  const q = useSearchParams();
  const router = useRouter();
  const [me, setMe] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [items, setItems] = useState<Item[] | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // The choices, shared by every label in the set.
  const [design, setDesign] = useState<LabelDesign>("quiet");
  const [size, setSize] = useState<LabelSize>("card");
  const { t, locale } = useT();
  const [language, setLanguage] = useState<LabelLanguage>(locale);
  // New labels start in the app's language (it settles just after the first render); saved ones keep theirs.
  useEffect(() => { setLanguage(l => (l === "en" || l === "cs") ? locale : l); }, [locale]);
  const [sales, setSales] = useState<LabelSales>("price");
  const [ceiling, setCeiling] = useState<LabelSales>("price"); // the most a non-artist may choose
  const [show, setShow] = useState<LabelShow>(DEFAULT_SHOW);
  const [place, setPlace] = useState({ name: "", city: "", from: "", to: "" });
  const [layout, setLayout] = useState<"sheet" | "exact">("sheet");
  const back = q.get("back") || "/dashboard/labels";

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    setMe(user.id);
    let list: Item[] = [];
    let base: LabelPlace | null = null;
    const ids = (q.get("ids") || "").split(",").filter(Boolean);
    const deal = q.get("deal");
    const project = q.get("project");
    const work = q.get("work");

    if (ids.length || deal) {
      // A deal that already has labels opens them, so codes on the wall keep working.
      const existing = await loadLabels(sb, ids.length ? { ids } : { deal: deal! });
      if (existing === null) { setError(t("lb.err_load")); return; }
      if (existing.length) {
        list = existing.filter(l => l.work).map(l => ({ work: l.work!, label: l, deal_id: l.deal_id, project_id: l.project_id, place_profile: l.place_profile, note: l.note || "" }));
        const f = existing[0];
        setDesign(f.design); setSize(f.size); setLanguage(f.language); setShow({ ...DEFAULT_SHOW, ...f.show });
        setPlace({ name: f.place_name || "", city: f.place_city || "", from: f.starts_on || "", to: f.ends_on || "" });
        const top = existing.reduce<LabelSales>((m, l) => (RANK[l.sales] > RANK[m] ? l.sales : m), "off");
        setSales(top);
        const artistOfAll = existing.every(l => l.work?.user_id === user.id);
        setCeiling(artistOfAll ? "price" : top);
      }
    }
    if (!list.length && deal) {
      const d = await placeFromDeal(sb, deal);
      if (!d) { setError(t("lb.err_deal")); return; }
      base = d.place;
      list = (await loadWorks(sb, d.artworkIds)).map(w => ({ work: w, deal_id: d.place.deal_id, project_id: d.place.project_id, place_profile: d.place.place_profile, note: "" }));
    }
    if (!list.length && project) {
      const { data: ds } = await sb.from("deals").select("id").eq("project_id", project).eq("status", "signed");
      for (const row of (ds || []) as { id: string }[]) {
        const d = await placeFromDeal(sb, row.id);
        if (!d) continue;
        base = base || d.place;
        const ws = await loadWorks(sb, d.artworkIds);
        list.push(...ws.map(w => ({ work: w, deal_id: row.id, project_id: project, place_profile: null, note: "" })));
      }
      if (!list.length) { setItems([]); return; }
    }
    if (!list.length && q.get("walls")) {
      const today = localDay();
      const { data: ds } = await sb.from("deals").select("id, contract_id").eq("venue_id", user.id).eq("status", "signed");
      for (const row of (ds || []) as { id: string }[]) {
        const d = await placeFromDeal(sb, row.id);
        if (!d || (d.place.ends_on && d.place.ends_on < today)) continue;
        base = base || d.place;
        const ws = await loadWorks(sb, d.artworkIds);
        list.push(...ws.map(w => ({ work: w, deal_id: row.id, project_id: null, place_profile: d.place.place_profile, note: "" })));
      }
      if (!list.length) { setItems([]); return; }
    }
    if (!list.length && work) {
      list = (await loadWorks(sb, [work])).map(w => ({ work: w, deal_id: null, project_id: null, place_profile: null, note: "" }));
    }
    if (!list.length) { setItems([]); return; }

    if (base) {
      setPlace({ name: base.place_name, city: base.place_city, from: base.starts_on || "", to: base.ends_on || "" });
      if (base.displayOnly) setSales("off");
      setShow(s => ({ ...s, place: !!base!.place_name && !!base!.project_id }));
      const allMine = list.every(i => i.work.user_id === user.id);
      setCeiling(allMine ? "price" : base.displayOnly ? "off" : "price");
    }
    setItems(list);
    const artists = Array.from(new Set(list.map(i => i.work.user_id).filter(Boolean))) as string[];
    const { data: ps } = await sb.from("profiles").select("id, full_name").in("id", artists);
    setNames(Object.fromEntries(((ps || []) as { id: string; full_name: string | null }[]).map(p => [p.id, p.full_name || ""])));
  }, [q]);
  useEffect(() => { load(); }, [load]);

  const isArtist = !!items?.length && items.every(i => i.work.user_id === me);
  const current = items?.[Math.min(active, (items?.length || 1) - 1)];
  const artistName = current?.work.user_id ? names[current.work.user_id] || "" : "";
  const editing = !!items?.some(i => i.label);

  async function save(print: boolean) {
    if (!items?.length || !me) return;
    setSaving(true); setError("");
    const sb = createClient();
    const ids: string[] = [];
    for (const it of items) {
      const row = {
        design, size, language, show,
        sales: salesFor(isArtist ? sales : (RANK[sales] <= RANK[ceiling] ? sales : ceiling), it.work),
        note: it.note.trim().slice(0, 140) || null,
        place_name: place.name.trim() || null, place_city: place.city.trim() || null,
        starts_on: place.from || null, ends_on: place.to || null,
      };
      const res = it.label
        ? await sb.from("wall_labels").update(row).eq("id", it.label.id).select("id").single()
        : await sb.from("wall_labels").insert({ ...row, artwork_id: it.work.id, created_by: me, deal_id: it.deal_id, project_id: it.project_id, place_profile: it.place_profile }).select("id").single();
      if (res.error || !res.data) {
        setSaving(false);
        setError(res.error?.message?.includes("Only the artist")
          ? t("lb.err_artist")
          : t("lb.err_save"));
        return;
      }
      ids.push((res.data as { id: string }).id);
    }
    setSaving(false);
    if (print) router.push(`/print/labels?ids=${ids.join(",")}&layout=${layout}&back=${encodeURIComponent(`/dashboard/labels/make?ids=${ids.join(",")}`)}`);
    else router.push("/dashboard/labels?saved=1");
  }

  if (items && !items.length) {
    return (
      <EmptyState title={t("lb.none")}
        description={t("lb.none_body")}
        action={<ButtonLink href="/dashboard/labels" variant="secondary">{t("lb.back_labels")}</ButtonLink>} />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <ButtonLink href={back.startsWith("/") ? back : "/dashboard/labels"} variant="ghost" size="sm" className="self-start"><ArrowLeft size={15} aria-hidden /> {t("lb.back")}</ButtonLink>
        <PageHeader
          title={editing ? t("lb.change") : t("lb.make")}
          description={editing
            ? t("lb.change_sub")
            : t("lb.make_sub")}
        />
      </div>
      {error && <Alert tone="bad">{error}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        {/* ── Preview ── */}
        <div className="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--header-h,64px)+16px)]">
          <Wall>
            {current ? (
              <WallLabelArt work={current.work} artistName={artistName} design={design} size={size} language={language}
                sales={isArtist ? sales : (RANK[sales] <= RANK[ceiling] ? sales : ceiling)} show={show} note={current.note} placeName={place.name}
                code={current.label?.code || "PREVIEW"} style={{ boxShadow: "0 1px 0 rgba(0,0,0,.08), 0 10px 24px rgba(0,0,0,.12)" }} />
            ) : <Skeleton className="h-[55mm] w-[85mm]" />}
          </Wall>
          <p className="font-ui text-caption text-fg-3">
            {current?.label ? t("lb.real_qr") : t("lb.real_qr_later")} {t("lb.larger", { dim: size === "stand" ? t("lb.s_stand_dim") : SIZES.find(s => s.key === size)?.dim || "" })}
          </p>

          {items && items.length > 1 && (
            <div className="flex flex-col gap-2">
              <span className="font-ui text-label font-semibold text-fg">{t("lb.in_set", { n: items.length })}</span>
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {items.map((it, i) => (
                  <li key={it.work.id}>
                    <button type="button" onClick={() => setActive(i)} aria-pressed={i === active}
                      className={cn("flex w-24 flex-col gap-1 rounded-control border-hair p-1.5 text-left transition", i === active ? "border-ink bg-surface shadow-hard-1" : "border-line hover:border-ink")}>
                      <span className="relative block aspect-square overflow-hidden rounded-[4px] bg-sunken">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {it.work.images?.[0] && <img loading="lazy" decoding="async" src={it.work.images[0]} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                      </span>
                      <span className="truncate font-ui text-caption font-semibold text-fg">{it.work.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* ── Choices ── */}
        <div className="flex flex-col gap-6">
          <Choice title={t("lb.design")}>
            <div className="grid grid-cols-2 gap-2">
              {DESIGNS.map(d => (
                <Tile key={d.key} on={design === d.key} onClick={() => setDesign(d.key)} title={t(`lb.d_${d.key}` as MessageKey)} line={t(`lb.d_${d.key}_l` as MessageKey)}
                  swatch={<span className={cn("block h-5 w-8 rounded-[3px] border-hair", d.key === "mango" ? "border-ink bg-mango" : d.key === "ink" ? "border-ink bg-ink" : "border-line-strong bg-surface")} />} />
              ))}
            </div>
          </Choice>

          <Choice title={t("lb.size")}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SIZES.map(s => <Tile key={s.key} on={size === s.key} onClick={() => setSize(s.key)} title={t(`lb.s_${s.key}` as MessageKey)} line={s.key === "stand" ? t("lb.s_stand_dim") : s.dim} />)}
            </div>
            <p className="font-ui text-caption text-fg-3">{t(`lb.s_${size}_l` as MessageKey)}</p>
          </Choice>

          <Choice title={t("lb.selling")} hint={isArtist ? t("lb.selling_hint") : undefined}>
            <div className="flex flex-col gap-2">
              {SALES.map(s => {
                const locked = !isArtist && RANK[s.key] > RANK[ceiling];
                const noPrice = s.key === "price" && current && current.work.price == null;
                const sold = current && isSold(current.work);
                return (
                  <button key={s.key} type="button" disabled={locked || !!sold} onClick={() => setSales(s.key)} aria-pressed={sales === s.key}
                    className={cn("flex items-start gap-3 rounded-control border-hair p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60",
                      sales === s.key ? "border-ink bg-surface shadow-hard-1" : "border-line bg-surface hover:border-ink")}>
                    <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-pill border-outline border-ink", sales === s.key && "bg-ink")}>
                      {sales === s.key && <span className="h-1.5 w-1.5 rounded-pill bg-mango" />}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-1.5 font-ui text-body-sm font-semibold text-fg">{t(`lb.sa_${s.key}` as MessageKey)}{locked && <Lock size={12} aria-hidden />}</span>
                      <span className="font-ui text-caption text-fg-3">
                        {locked ? t("lb.locked") : noPrice ? t("lb.no_price") : t(`lb.sa_${s.key}_l` as MessageKey)}
                      </span>
                    </span>
                  </button>
                );
              })}
              {current && isSold(current.work) && <p className="font-ui text-caption text-fg-3">{t("lb.sold")}</p>}
            </div>
          </Choice>

          <Choice title={t("lb.shows")} hint={t("lb.shows_hint")}>
            <div className="flex flex-col divide-y divide-line rounded-control border-hair border-line bg-surface">
              {([["year", t("lb.f_year")], ["medium", t("lb.f_medium")], ["size", t("lb.f_size")], ["place", t("lb.f_place")], ["note", t("lb.f_note")]] as const).map(([k, name]) => (
                <label key={k} className="flex items-center justify-between gap-3 px-3 py-2.5 font-ui text-body-sm text-fg">
                  {name}
                  <Switch checked={!!show[k]} onChange={v => setShow(s => ({ ...s, [k]: v }))} label={name} />
                </label>
              ))}
            </div>
            {show.note && current && (
              <Field label={items && items.length > 1 ? t("lb.note_for", { title: current.work.title }) : t("lb.note")} hint={t("lb.note_hint", { n: current.note.length })}>
                {p => <Input {...p} maxLength={140} value={current.note} placeholder={t("lb.note_ph")}
                  onChange={e => setItems(list => list && list.map((it, i) => (i === active ? { ...it, note: e.target.value } : it)))} />}
              </Field>
            )}
          </Choice>

          <Choice title={t("lb.where")} hint={t("lb.where_hint")}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("lb.place")}>{p => <Input {...p} value={place.name} maxLength={120} placeholder={t("lb.place_ph")} onChange={e => setPlace(s => ({ ...s, name: e.target.value }))} />}</Field>
              <Field label={t("lb.city")}>{p => <Input {...p} value={place.city} maxLength={120} placeholder={t("lb.city_ph")} onChange={e => setPlace(s => ({ ...s, city: e.target.value }))} />}</Field>
              <Field label={t("lb.from")}>{p => <Input {...p} type="date" value={place.from} onChange={e => setPlace(s => ({ ...s, from: e.target.value }))} />}</Field>
              <Field label={t("lb.until")}>{p => <Input {...p} type="date" value={place.to} min={place.from || undefined} onChange={e => setPlace(s => ({ ...s, to: e.target.value }))} />}</Field>
            </div>
          </Choice>

          <Choice title={t("lb.language")}>
            <div className="grid grid-cols-3 gap-2">
              {([["cs", t("lb.l_cs")], ["en", t("lb.l_en")], ["both", t("lb.l_both")]] as const).map(([k, name]) => (
                <Tile key={k} on={language === k} onClick={() => setLanguage(k)} title={name} />
              ))}
            </div>
          </Choice>

          <Card padding="lg" className="flex flex-col gap-4">
            <Field label={t("lb.print_on")} hint={layout === "sheet" ? t("lb.sheet_hint") : t("lb.exact_hint")}>
              {p => (
                <Select {...p} value={layout} onChange={e => setLayout(e.target.value as "sheet" | "exact")}>
                  <option value="sheet">{t("lb.sheet")}</option>
                  <option value="exact">{t("lb.exact")}</option>
                </Select>
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" disabled={!items || saving} onClick={() => save(true)}>
                <Printer size={15} aria-hidden /> {saving ? t("lb.saving") : items && items.length > 1 ? t("lb.save_print_n", { n: items.length }) : t("lb.save_print")}
              </Button>
              <Button variant="secondary" disabled={!items || saving} onClick={() => save(false)}><Check size={15} aria-hidden /> {t("lb.save")}</Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** The preview sits on a bit of wall, enlarged to fill it (up to 1.6×) or shrunk on narrow screens. */
function Wall({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState<number | undefined>();
  useEffect(() => {
    const fit = () => {
      if (!outer.current || !inner.current) return;
      const avail = outer.current.clientWidth - 48;
      const w = inner.current.scrollWidth;
      const s = Math.min(1.6, avail / Math.max(1, w), 480 / Math.max(1, inner.current.scrollHeight));
      setScale(s); setH(inner.current.scrollHeight * s + 64);
    };
    fit();
    const ro = new ResizeObserver(fit);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="relative flex items-center justify-center overflow-hidden rounded-card bg-[#EDE6D8] px-6 py-8" style={{ minHeight: h }}>
      <div ref={inner} style={{ transform: `scale(${scale})`, transformOrigin: "center" }}>{children}</div>
    </div>
  );
}

function Choice({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-ui text-body font-semibold text-fg">{title}</h2>
        {hint && <p className="font-ui text-caption text-fg-3">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Tile({ on, onClick, title, line, swatch }: { on: boolean; onClick: () => void; title: string; line?: string; swatch?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={cn("flex min-w-0 flex-col items-start gap-1 rounded-control border-hair bg-surface p-3 text-left transition", on ? "border-ink shadow-hard-1" : "border-line hover:border-ink")}>
      <span className="flex items-center gap-2 font-ui text-body-sm font-semibold text-fg">{swatch}{title}</span>
      {line && <span className="font-ui text-caption text-fg-3">{line}</span>}
    </button>
  );
}
