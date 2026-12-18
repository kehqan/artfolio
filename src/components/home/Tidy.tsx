"use client";
// "Your week in one minute" (less manual work, PR 3). The only upkeep an
// artist does: a few cards about things Artomango could not work out by
// itself (database/migrations/20261223_less_manual_work.sql, tidy_cards).
// One tap per card, swipe-like motion to the next, then "That's your week".
// Home shows a small strip when there is something to check; the Monday
// email opens the same sheet (/dashboard?sheet=tidy).
import { useCallback, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Check, ChevronRight, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { Button, Sheet, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useMarkSold } from "@/components/sold/useMarkSold";

export type TidyCard = {
  kind: "hold_ended" | "buy_tap" | "details" | "stale";
  ref: string; id: string | null; title: string | null; image: string | null; at: string | null; n: number | null;
};

/** The cards for the signed-in artist; [] before the SQL is run. */
export function useTidy(me: string | null) {
  const [cards, setCards] = useKept<TidyCard[] | null>("home:tidy", null);
  useRefresh("home:tidy", async () => {
    if (!me) return;
    const { data, error } = await createClient().rpc("tidy_cards");
    setCards(error ? [] : ((data as TidyCard[]) || []));
  }, { ready: !!me });
  return [cards, setCards] as const;
}

const tile = "am-press flex min-w-0 rounded-card border-hair border-line bg-surface p-4 transition hover:border-ink hover:shadow-hard-1";

/** Home's strip: shown only when something needs a look. */
export function TidyWidget({ n, images, onOpen }: { n: number; images: string[]; onOpen: () => void }) {
  const { t, tn } = useT();
  return (
    <button type="button" onClick={onOpen} className={cn(tile, "w-full flex-row items-center gap-4 text-left")}>
      <span className="relative h-12 w-12 shrink-0" aria-hidden>
        {images.slice(0, 3).map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={src + i} src={src} alt="" className="absolute h-10 w-10 rounded-control border-hair border-ink object-cover"
            style={{ left: i * 4, top: i * 4, transform: `rotate(${(i - 1) * 4}deg)` }} />
        ))}
        {!images.length && <span className="grid h-12 w-12 place-items-center rounded-pill bg-mango-soft"><Sparkles size={20} /></span>}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">{t("tidy.kicker")}</span>
        <span className="font-ui text-body font-semibold text-fg">{tn("tidy.widget", n)}</span>
        <span className="truncate font-ui text-body-sm text-fg-3">{t("tidy.widget_sub")}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-fg-3" />
    </button>
  );
}

export function TidySheet({ open, onClose, cards, setCards, seen }: {
  open: boolean; onClose: () => void; cards: TidyCard[]; setCards: (c: TidyCard[]) => void; seen?: number;
}) {
  const { t, tn, locale } = useT();
  const markSold = useMarkSold();
  // How many there were when the sheet opened, for "2 of 4".
  const [total, setTotal] = useState(cards.length);
  const [leaving, setLeaving] = useState(false);
  const card = cards[0];
  const done = total - cards.length;
  if (open && cards.length > total) setTotal(cards.length);

  const next = useCallback((after?: () => void) => {
    setLeaving(true);
    setTimeout(() => { setLeaving(false); setCards(cards.slice(1)); after?.(); }, 220);
  }, [cards, setCards]);

  function answer(c: TidyCard, a: "yes" | "not_yet" | "keep" | "not_for_sale" | "later") {
    next();
    void createClient().rpc("tidy_answer", { p_kind: c.kind, p_ref: c.ref, p_answer: a });
  }
  function sold(c: TidyCard) {
    if (!c.id) return;
    const rest = cards.slice(1);
    markSold([{ id: c.id, title: c.title }], {
      apply: () => next(),
      revert: () => setCards([c, ...rest]),
      done: () => { void createClient().rpc("tidy_answer", { p_kind: c.kind, p_ref: c.ref, p_answer: "yes" }); },
    });
  }

  const months = (at: string | null) => Math.max(4, Math.floor((Date.now() - new Date(at || Date.now()).getTime()) / (30.4 * 864e5)));
  const title = (c: TidyCard) => { const x = c.title || t("works.untitled"); return locale === "cs" ? `„${x}“` : `“${x}”`; };

  return (
    <Sheet open={open} onClose={onClose} title={t("tidy.title")}
      description={card ? t("tidy.of", { i: Math.min(done + 1, total), n: total }) : undefined}>
      {card ? (
        <div key={card.kind + card.ref} className={cn("flex flex-col gap-4", leaving ? "am-tidy-out" : "am-push-in")}>
          {/* Progress: one pip per card, filled as you go. */}
          <div className="flex gap-1.5" aria-hidden>
            {Array.from({ length: total }).map((_, i) => (
              <span key={i} className={cn("h-1 flex-1 rounded-pill transition-colors duration-300", i < done ? "bg-ink" : i === done ? "bg-mango" : "bg-sunken")} />
            ))}
          </div>

          {card.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.image} alt="" className="aspect-[4/3] w-full rounded-card border-hair border-line bg-sunken object-cover" />
          )}

          <div className="flex flex-col gap-1">
            <h3 className="font-display text-h2 font-extrabold leading-tight text-fg">
              {card.kind === "hold_ended" && t("tidy.hold_q", { title: title(card) })}
              {card.kind === "buy_tap" && t("tidy.tap_q", { title: title(card) })}
              {card.kind === "details" && tn("tidy.details_q", card.n ?? 1)}
              {card.kind === "stale" && tn("tidy.stale_q", months(card.at), { title: title(card) })}
            </h3>
            <p className="font-ui text-body-sm text-fg-2">
              {card.kind === "hold_ended" && t("tidy.hold_sub")}
              {card.kind === "buy_tap" && tn("tidy.tap_sub", card.n ?? 1)}
              {card.kind === "details" && t("tidy.details_sub")}
              {card.kind === "stale" && t("tidy.stale_sub")}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {(card.kind === "hold_ended" || card.kind === "buy_tap" || card.kind === "stale") && (
              <Button variant="primary" className="am-press h-14 w-full text-body shadow-hard-2" onClick={() => sold(card)}>
                <BadgeCheck size={18} aria-hidden /> {card.kind === "hold_ended" ? t("tidy.hold_yes") : t("sold.it_sold")}
              </Button>
            )}
            {card.kind === "details" && (
              <Link href="/dashboard/works" onClick={() => { void createClient().rpc("tidy_answer", { p_kind: "details", p_ref: card.ref, p_answer: "later" }); onClose(); }}
                className="am-press inline-flex h-14 w-full items-center justify-center gap-2 rounded-control border-outline border-ink bg-mango font-ui text-body font-bold text-on-mango shadow-hard-2">
                {t("tidy.fix")}
              </Link>
            )}
            <div className="grid grid-flow-col auto-cols-fr gap-2">
              {card.kind === "hold_ended" && <Quiet label={t("tidy.hold_no")} onClick={() => answer(card, "keep")} />}
              {card.kind === "buy_tap" && <Quiet label={t("tidy.not_yet")} onClick={() => answer(card, "not_yet")} />}
              {card.kind === "details" && <Quiet label={t("tidy.later")} onClick={() => answer(card, "later")} />}
              {card.kind === "stale" && <>
                <Quiet label={t("tidy.keep")} onClick={() => answer(card, "keep")} />
                <Quiet label={t("tidy.not_for_sale")} onClick={() => answer(card, "not_for_sale")} />
              </>}
            </div>
          </div>
        </div>
      ) : (
        // Finished: the proof that the app did the rest.
        <div className="am-push-in flex flex-col items-center gap-3 py-4 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-pill border-outline border-ink bg-ok-well text-ok shadow-hard-1"><Check size={30} aria-hidden /></span>
          <h3 className="font-display text-h2 font-extrabold">{t("tidy.done_title")}</h3>
          <p className="max-w-[34ch] font-ui text-body text-fg-2">{t("tidy.done_sub")}</p>
          {!!seen && <p className="font-ui text-body-sm font-semibold text-fg">{tn("tidy.done_seen", seen)}</p>}
          <Button variant="primary" className="mt-2 h-12 w-full" onClick={onClose}>{t("tidy.done_cta")}</Button>
        </div>
      )}
      <style>{`.am-tidy-out{animation:am-tidy-out .22s cubic-bezier(.4,0,1,1) forwards}@keyframes am-tidy-out{to{opacity:0;transform:translateX(-28%) rotate(-3deg)}}@media (prefers-reduced-motion:reduce){.am-tidy-out{animation:none;opacity:0}}`}</style>
    </Sheet>
  );
}

function Quiet({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className="am-press h-12 rounded-control border-outline border-ink bg-surface px-3 font-ui text-label font-bold text-fg">
      {label}
    </button>
  );
}
