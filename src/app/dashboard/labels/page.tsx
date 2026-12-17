"use client";
// Labels (handoff X-LABELS), under You: the labels on walls with their
// scans, works ready for a label, one big "Print a sheet" button, and the
// full numbers (Out in the world) one tap away.
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Printer } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Button, ButtonLink, ListSection, NeverEmpty, Row, Skeleton } from "@/components/ui";
import { ScanStats } from "@/components/labels/ScanStats";
import { type LabelBundle, type StatRow, loadLabels, loadStats, sizeOf } from "@/lib/labels";
import { useT } from "@/lib/i18n";

type Work = { id: string; title: string; images: string[] | null; status: string | null };

export default function LabelsPage() {
  const router = useRouter();
  const { t, tn } = useT();
  const [labels, setLabels] = useState<LabelBundle[] | null>(null);
  const [stats, setStats] = useState<StatRow[]>([]);
  const [mine, setMine] = useState<Work[]>([]);
  const [venue, setVenue] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [numbers, setNumbers] = useState(false);

  useEffect(() => {
    setSaved(new URLSearchParams(window.location.search).has("saved"));
    const sb = createClient();
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return;
      const [list, { data: prof }, { data: works }] = await Promise.all([
        loadLabels(sb, { all: true }),
        sb.from("profiles").select("role").eq("id", user.id).maybeSingle(),
        sb.from("artworks").select("id, title, images, status").eq("user_id", user.id).order("created_at", { ascending: false }).limit(200),
      ]);
      if (!list) { setError(t("common.try_again")); setLabels([]); return; }
      setLabels(list);
      setVenue(["venue", "gallery"].includes((prof as { role?: string } | null)?.role || ""));
      setMine((works || []) as Work[]);
      setStats(await loadStats(sb, list.map(l => l.id)));
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scans = useMemo(() => {
    const all: Record<string, number> = {};
    let month = 0;
    // Same window as Home and Works: the last 7 days.
    const since = Date.now() - 7 * 864e5;
    stats.forEach(r => {
      if (r.action !== "scan") return;
      all[r.label_id] = (all[r.label_id] || 0) + r.n;
      if (new Date(r.hour).getTime() > since) month += r.n;
    });
    return { all, month };
  }, [stats]);

  const labelled = new Set((labels || []).map(l => l.artwork_id));
  const ready = mine.filter(w => !labelled.has(w.id) && !["sold", "archived"].includes((w.status || "").toLowerCase())).slice(0, 5);
  const print = (ids: string[]) => router.push(`/print/labels?ids=${ids.join(",")}&layout=sheet`);
  const thumb = (src?: string | null) => (
    <span className="block h-12 w-12 overflow-hidden rounded-control border-hair border-line bg-sunken">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img loading="lazy" decoding="async" src={src} alt="" className="h-full w-full object-cover" />}
    </span>
  );

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-display leading-none text-fg">{t("labels.title")}</h1>
        <p className="font-ui text-body text-fg-2">
          {labels ? [t("labels.on_walls", { n: labels.length }), t("labels.scans_month", { n: scans.month })].join(" · ") : " "}
        </p>
      </header>
      {saved && <Alert tone="ok">{t("labels.saved")}</Alert>}
      {error && <Alert tone="bad">{error}</Alert>}

      {!labels ? <Skeleton className="h-48 w-full rounded-card" /> : (
        <>
          {labels.length === 0 ? (
            <NeverEmpty title={t("labels.empty_title")} body={t("labels.empty_body")}
              example={<div className="flex items-center gap-3 rounded-control bg-surface p-3"><span className="grid h-14 w-14 place-items-center rounded-chip border-outline border-ink font-ui text-caption font-bold">QR</span><span className="flex flex-col"><span className="font-ui text-body font-semibold">Evening Water</span><span className="font-ui text-caption text-fg-3">Lena H. · 2026 · 40 × 50 cm</span></span></div>}
              action={venue
                ? <ButtonLink href="/dashboard/labels/make?walls=1" variant="primary" className="am-press"><Printer size={16} aria-hidden /> {t("labels.walls_all")}</ButtonLink>
                : mine[0] ? <ButtonLink href={`/dashboard/labels/make?work=${mine[0].id}`} variant="primary" className="am-press"><Plus size={16} aria-hidden /> {t("labels.make")}</ButtonLink> : undefined} />
          ) : (
            <ListSection>
              {labels.map(l => (
                <Row key={l.id} lead={thumb(l.work?.images?.[0])} title={l.work?.title || "—"}
                  sub={[l.place_name || t("labels.no_place"), sizeOf(l.size).name, l.language ? t(`lang.${l.language}` as "lang.cs") : ""].filter(Boolean).join(" · ")}
                  trail={<span className="font-bold text-fg">{tn("labels.scans", scans.all[l.id] || 0)}</span>}
                  href={`/dashboard/labels/make?ids=${l.id}`} chevron={false} />
              ))}
            </ListSection>
          )}

          {!venue && ready.length > 0 && (
            <ListSection title={t("labels.ready")}>
              {ready.map(w => (
                <Row key={w.id} lead={thumb(w.images?.[0])} title={w.title} sub={t("labels.not_on_wall")}
                  trail={<span className="font-bold text-fg">{t("labels.make")}</span>} href={`/dashboard/labels/make?work=${w.id}`} chevron={false} />
              ))}
            </ListSection>
          )}

          {labels.length > 0 && (
            <Button variant="primary" className="am-press h-14 w-full text-body font-bold" onClick={() => print(labels.map(l => l.id))}>
              <Printer size={18} aria-hidden /> {t("labels.print_sheet")}
            </Button>
          )}
          {venue && labels.length > 0 && (
            <ButtonLink href="/dashboard/labels/make?walls=1" variant="secondary" className="am-press w-full">{t("labels.walls_all")}</ButtonLink>
          )}

          {labels.length > 0 && (
            <button type="button" onClick={() => setNumbers(v => !v)} aria-expanded={numbers}
              className="am-press self-start font-ui text-body font-semibold text-fg underline decoration-2 underline-offset-4">
              {numbers ? t("labels.hide_numbers") : t("labels.numbers")}
            </button>
          )}
          {numbers && <div className="am-push-in"><ScanStats labelIds={labels.map(l => l.id)} title={t("home.week_quiet")} showPeople={!venue} /></div>}
        </>
      )}
      <p className="font-ui text-caption text-fg-3">{t("labels.privacy")}</p>
    </div>
  );
}
