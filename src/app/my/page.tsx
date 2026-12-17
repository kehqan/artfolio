"use client";
// Your art (Main frames Y1, Y3, Y5): what a visitor kept (♡) and reserved,
// kept in this browser. No account, no profile. Reservations show their
// live state from the payment page's code.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, Heart, X } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { LangSwitch, readHolds, readShelf, type Hold, type ShelfItem } from "@/components/public/BuyBar";
import { ButtonLink, NeverEmpty } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { I18nProvider, useT } from "@/lib/i18n";
import type { Reservation } from "@/lib/pay";

type BeforeInstall = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export default function MyArtPage() {
  return <I18nProvider visitor><MyArt /></I18nProvider>;
}

function MyArt() {
  const { t } = useT();
  const [kept, setKept] = useState<ShelfItem[] | null>(null);
  const [holds, setHolds] = useState<(Hold & { r?: Reservation | null })[]>([]);
  const [install, setInstall] = useState<BeforeInstall | null>(null);
  const [removed, setRemoved] = useState<{ item: ShelfItem; at: number } | null>(null);

  useEffect(() => {
    setKept(readShelf());
    const hs = readHolds();
    setHolds(hs);
    const sb = createClient();
    Promise.all(hs.slice(0, 12).map(h => sb.rpc("reservation", { p_code: h.code }).then(({ data }) => ((Array.isArray(data) ? data[0] : data) as Reservation) || null)))
      .then(rs => setHolds(hs.map((h, i) => ({ ...h, r: rs[i] }))));
    const onPrompt = (e: Event) => { e.preventDefault(); setInstall(e as BeforeInstall); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function remove(item: ShelfItem) {
    const next = (kept || []).filter(i => i.id !== item.id);
    try { localStorage.setItem("am_shelf", JSON.stringify(next)); } catch { /* private mode */ }
    setKept(next); setRemoved({ item, at: Date.now() });
    window.dispatchEvent(new Event("am-shelf"));
  }
  function undo() {
    if (!removed) return;
    const next = [removed.item, ...(kept || [])];
    try { localStorage.setItem("am_shelf", JSON.stringify(next)); } catch { /* private mode */ }
    setKept(next); setRemoved(null);
    window.dispatchEvent(new Event("am-shelf"));
  }
  useEffect(() => { if (!removed) return; const id = setTimeout(() => setRemoved(null), 6000); return () => clearTimeout(id); }, [removed]);

  const live = holds.filter(h => h.r);
  const empty = kept !== null && kept.length === 0 && live.length === 0;
  const stateOf = (r: Reservation) =>
    r.status === "completed" ? t("my.st_yours") : r.status === "cancelled" ? t("my.st_ended") : r.buyer_claimed_at ? t("my.st_claimed") : t("my.st_held");

  return (
    <div className="min-h-screen bg-page pb-16">
      <header className="border-b-hair border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between px-4"><Wordmark /><LangSwitch /></div>
      </header>
      <main className="mx-auto flex max-w-[640px] flex-col gap-6 px-4 pt-6">
        <div>
          <h1 className="font-display text-h1 leading-tight text-fg">{t("my.title")}</h1>
          <p className="pt-1 font-ui text-body text-fg-2">{t("my.line")}</p>
        </div>

        {empty && (
          <NeverEmpty title={t("my.empty")} body={t("my.empty_line")}
            action={<ButtonLink href="/explore" variant="primary">{t("my.explore")}</ButtonLink>} />
        )}

        {live.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("my.reserved")}</h2>
            <ul className="overflow-hidden rounded-card border-outline border-ink bg-surface">
              {live.map(h => (
                <li key={h.code} className="border-b-hair border-line last:border-b-0">
                  <Link href={`/pay/${h.code}`} className="am-press flex items-center gap-3 px-3 py-3 hover:bg-sunken">
                    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-control bg-sunken">{h.r!.image && <img src={h.r!.image} alt="" className="h-full w-full object-cover" />}</span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-ui text-body font-semibold text-fg">{h.r!.title}</span>
                      <span className="truncate font-ui text-body-sm text-fg-2">{[h.r!.artist_name, stateOf(h.r!)].filter(Boolean).join(" · ")}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-2" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {kept && kept.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("my.kept")} · {kept.length}</h2>
            <ul className="am-stagger grid grid-cols-2 gap-3 sm:grid-cols-3">
              {kept.map(i => (
                <li key={i.id} className="relative">
                  <Link href={i.href} className="am-press block">
                    <span className="block aspect-[4/5] overflow-hidden rounded-card border-outline border-ink bg-sunken">
                      {i.image && <img src={i.image} alt="" className="h-full w-full object-cover" />}
                    </span>
                    <span className="block truncate pt-1.5 font-ui text-body-sm font-semibold text-fg">{i.title}</span>
                  </Link>
                  <button type="button" onClick={() => remove(i)} aria-label={t("my.remove", { title: i.title })}
                    className="am-press absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-pill bg-surface/90 text-fg shadow-hard-1">
                    <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!empty && (
          <section className="flex flex-col gap-3 rounded-card bg-sunken p-4">
            <p className="flex items-center gap-2 font-ui text-body-sm text-fg-2"><Heart size={16} aria-hidden /> {t("my.private")}</p>
            {install && (
              <button type="button" onClick={async () => { await install.prompt(); setInstall(null); }}
                className="am-press inline-flex h-11 w-fit items-center gap-2 rounded-pill border-outline border-ink bg-surface px-4 font-ui text-label font-semibold text-fg">
                <Download size={16} aria-hidden /> {t("my.install")}
              </button>
            )}
          </section>
        )}
      </main>

      {removed && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-nav mx-auto flex max-w-[600px] items-center justify-between gap-3 rounded-card bg-ink px-4 py-3 text-on-inverse shadow-hard-2" style={{ animation: "am-rise 220ms ease-out both" }}>
          <span className="truncate font-ui text-body-sm">{t("my.removed", { title: removed.item.title })}</span>
          <button type="button" onClick={undo} className="font-ui text-label font-bold text-mango">{t("common.undo")}</button>
        </div>
      )}
    </div>
  );
}
