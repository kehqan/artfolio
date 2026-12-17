"use client";
// The page we show a café (/wish/<id>): how many artists asked for its
// walls and the works they would hang. No names, no emails. An artist who
// knows the owner sends this link or prints it as a card (?print=1).
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Wordmark } from "@/components/brand/Wordmark";
import { LangSwitch } from "@/components/public/BuyBar";
import { QrCode } from "@/components/labels/QrCode";
import { WallArt } from "@/components/places/WallArt";
import { createClient } from "@/lib/supabase/client";
import { I18nProvider, useT } from "@/lib/i18n";
import { cn } from "@/components/ui";

type Pitch = { name: string; district: string | null; photo: string | null; status: string; asks: number; works: number; images: string[]; districts: { name: string; n: number }[]; notes: string[] };

export default function WishPitchPage() {
  return <I18nProvider visitor><PitchView /></I18nProvider>;
}

function PitchView() {
  const { id } = useParams<{ id: string }>();
  const { t, tn } = useT();
  const [p, setP] = useState<Pitch | null | undefined>(undefined);
  const [print, setPrint] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    setPrint(new URLSearchParams(window.location.search).get("print") === "1");
    setUrl(`${window.location.origin}/wish/${id}`);
    createClient().rpc("wish_pitch", { p_place: id }).then(({ data }) => {
      const row = (Array.isArray(data) ? data[0] : data) as Pitch | undefined;
      setP(row ? { ...row, images: (row.images || []).filter(Boolean), districts: row.districts || [], notes: (row.notes || []).filter(Boolean) } : null);
    });
  }, [id]);
  useEffect(() => { if (print && p) setTimeout(() => window.print(), 600); }, [print, p]);

  if (p === undefined) return <main className="min-h-screen bg-page" />;
  if (p === null) return (
    <main className="grid min-h-screen place-items-center bg-page p-6 text-center font-ui text-body text-fg-2">{t("wish.gone")}</main>
  );
  const n = Math.max(p.asks, 1);

  const card = (
    <section className={cn("flex flex-col gap-4 rounded-card border-outline border-ink bg-surface p-6 shadow-hard-2", print && "shadow-none")}>
      <div className="flex items-center gap-3">
        <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-control">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.photo ? <img src={p.photo} alt="" className="h-full w-full object-cover" /> : <WallArt seed={String(id)} />}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-ui text-label font-semibold text-fg-2">{t("wish.for")}</span>
          <b className="truncate font-display text-[24px] font-extrabold leading-tight">{p.name}</b>
        </span>
      </div>
      <div>
        <b className="block font-display text-[120px] font-black leading-[96px] tracking-tight tabular-nums">{n}</b>
        <span className="font-display text-[28px] font-extrabold leading-tight">{tn("wish.pitch_line", n)}</span>
      </div>
      {p.images.length > 0 && (
        <ul className="grid grid-cols-4 gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {p.images.slice(0, print ? 8 : 12).map((src, i) => <li key={i}><img src={src} alt="" className="aspect-[4/5] w-full rounded-[6px] object-cover" /></li>)}
        </ul>
      )}
      {p.districts.length > 0 && !print && (
        <ul className="flex flex-col gap-2.5 rounded-card border-hair border-line p-4">
          {p.districts.map(d => (
            <li key={d.name} className="flex items-center gap-3 font-ui text-label font-semibold">
              <span className="w-24 truncate">{d.name}</span>
              <span className="h-3 flex-1 rounded-pill bg-sunken"><span className="block h-full rounded-pill bg-ink" style={{ width: `${Math.round((d.n / n) * 100)}%` }} /></span>
              <b className="w-6 text-right font-display text-[18px] tabular-nums">{d.n}</b>
            </li>
          ))}
        </ul>
      )}
      {p.notes.length > 0 && !print && (
        <div className="flex flex-col gap-2">
          <span className="font-ui text-label font-bold text-fg-2">{t("wish.notes_title")}</span>
          {p.notes.map((q, i) => <blockquote key={i} className="border-l-2 border-ink pl-3 font-ui text-body-sm text-fg">{q}</blockquote>)}
        </div>
      )}
      <div className="flex items-center gap-4">
        {url && <QrCode value={url} className="h-24 w-24 shrink-0" title={t("wish.scan")} />}
        <span className="font-ui text-body-sm font-semibold text-fg-2">{t("wish.pitch_how")}</span>
      </div>
    </section>
  );

  if (print) return <main className="mx-auto max-w-[440px] bg-white p-6 font-ui text-fg">{card}</main>;

  return (
    <main className="min-h-screen bg-page font-ui text-fg">
      <header className="mx-auto flex max-w-[560px] items-center justify-between px-5 py-4"><Wordmark /><LangSwitch /></header>
      <div className="mx-auto flex max-w-[560px] flex-col gap-5 px-5 pb-16">
        {card}
        <div className="flex flex-col gap-3 rounded-card border-outline border-ink bg-mango p-5 shadow-hard-1">
          <b className="font-display text-h3">{t("wish.pitch_cta_title")}</b>
          <span className="font-ui text-body-sm font-semibold">{t("wish.pitch_cta_body")}</span>
          <div className="flex flex-wrap gap-2.5">
            <a href={`mailto:hello@artomango.com?subject=${encodeURIComponent(`${p.name}: ${t("wish.open_wall")}`)}`} className="am-press inline-flex h-12 items-center rounded-control border-outline border-ink bg-surface px-5 font-ui text-body font-bold">{t("wish.open_wall")}</a>
            <a href="/register?role=venue" className="am-press inline-flex h-12 items-center rounded-control border-outline border-ink bg-mango px-5 font-ui text-body font-bold">{t("wish.join_venue")}</a>
          </div>
        </div>
      </div>
    </main>
  );
}
