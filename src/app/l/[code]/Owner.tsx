"use client";
// Scan your own label (less manual work, PR 2). At a fair or on hang day the
// artist scans the QR on their own label: instead of the visitor's Buy bar
// they get one card to say what happened. One tap, the rest follows (the
// same mark_sold as everywhere else). Only the signed-in artist sees it; the
// page itself stays cached and the same for everyone.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Check, Clock, ArrowRight, PackageOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { markSoldNow, soldLines, type SoldResult } from "@/components/sold/useMarkSold";
import { useT } from "@/lib/i18n";
import { cn } from "@/components/ui";

/** True when the person looking is the artist who made the work. */
export function useIsOwner(artistId: string | null | undefined): boolean {
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!artistId) return;
    createClient().auth.getUser().then(({ data: { user } }) => setMine(!!user && user.id === artistId)).catch(() => {});
  }, [artistId]);
  return mine;
}

type Phase =
  | { k: "idle" }
  | { k: "undo"; paid: boolean }
  | { k: "sold"; r: SoldResult }
  | { k: "down" }
  | { k: "error" };

export function OwnerCard({ workId, code, sold, onSold }: {
  workId: string; code: string; sold: boolean; onSold: () => void;
}) {
  const { t, tn } = useT();
  const [phase, setPhase] = useState<Phase>({ k: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // The same promise as in the app: changes at once, Undo for a few seconds.
  function sell(paid: boolean) {
    setPhase({ k: "undo", paid });
    timer.current = setTimeout(async () => {
      const res = await markSoldNow([workId], paid);
      if (!res.ok) { setPhase({ k: "error" }); return; }
      setPhase({ k: "sold", r: res.r });
      onSold();
    }, 5000);
  }
  function undo() { if (timer.current) clearTimeout(timer.current); setPhase({ k: "idle" }); }

  async function takeDown() {
    const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const { error } = await createClient().from("wall_labels").update({ ends_on: y }).eq("code", code);
    setPhase(error ? { k: "error" } : { k: "down" });
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-nav px-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
      <section aria-label={t("own.title")}
        className="am-sheet-in pointer-events-auto mx-auto flex max-w-[560px] flex-col gap-3 rounded-card border-outline border-ink bg-surface p-4 shadow-hard-2">
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="font-display text-h3 font-extrabold leading-tight">{t("own.title")}</h2>
            <p className="font-ui text-caption text-fg-2">{phase.k === "idle" ? t("own.sub") : t("own.only_you")}</p>
          </div>
          <Link href={`/dashboard/artworks/${workId}`} className="am-press inline-flex shrink-0 items-center gap-1 font-ui text-label font-semibold text-fg-2 hover:text-fg">
            {t("own.open")} <ArrowRight size={14} aria-hidden />
          </Link>
        </header>

        {phase.k === "idle" && !sold && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => sell(true)}
              className="am-press col-span-2 inline-flex h-14 items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-1">
              <BadgeCheck size={20} aria-hidden /> {t("sold.it_sold")}
            </button>
            <OwnBtn icon={<Clock size={18} aria-hidden />} label={t("own.sold_later")} onClick={() => sell(false)} />
            <OwnBtn icon={<PackageOpen size={18} aria-hidden />} label={t("own.down")} onClick={takeDown} />
          </div>
        )}
        {phase.k === "idle" && sold && (
          <OwnBtn icon={<PackageOpen size={18} aria-hidden />} label={t("own.down")} onClick={takeDown} />
        )}

        {phase.k === "undo" && (
          <div role="status" className="flex items-center gap-3 rounded-control bg-sunken px-4 py-3">
            <span className="relative h-5 w-5 shrink-0" aria-hidden>
              <svg viewBox="0 0 20 20" className="h-5 w-5 -rotate-90"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="3" />
                <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="50.3" className="am-own-count" /></svg>
            </span>
            <span className="flex-1 font-ui text-body-sm font-semibold">{t("own.saving")}</span>
            <button type="button" onClick={undo} className="am-press h-10 rounded-pill border-outline border-ink px-4 font-ui text-label font-bold">{t("own.undo")}</button>
          </div>
        )}

        {phase.k === "sold" && (
          <ul className="am-stagger flex flex-col gap-1.5" aria-label={t(phase.r.paid ? "sold.done_title" : "sold.done_title_waiting")}>
            <li className="font-ui text-body font-bold">{t(phase.r.paid ? "sold.done_title" : "sold.done_title_waiting")}</li>
            {soldLines(phase.r, t, tn).map(line => (
              <li key={line} className="flex items-center gap-2 font-ui text-body-sm text-fg">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-pill bg-ok-well text-ok"><Check size={13} aria-hidden /></span>
                {line.charAt(0).toUpperCase() + line.slice(1)}
              </li>
            ))}
          </ul>
        )}

        {phase.k === "down" && <p role="status" className="font-ui text-body-sm font-semibold">{t("own.down_done")}</p>}
        {phase.k === "error" && <p role="alert" className="font-ui text-body-sm text-bad">{t("own.failed")}</p>}
      </section>
      <style>{`.am-own-count{stroke-dashoffset:0;animation:am-own-count 5s linear forwards}@keyframes am-own-count{to{stroke-dashoffset:50.3}}@media (prefers-reduced-motion:reduce){.am-own-count{animation:none}}`}</style>
    </div>
  );
}

function OwnBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("am-press inline-flex h-12 items-center justify-center gap-2 rounded-control border-outline border-ink bg-surface px-3 font-ui text-label font-bold text-fg")}>
      {icon} {label}
    </button>
  );
}
