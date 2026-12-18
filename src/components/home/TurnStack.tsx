"use client";
// The top of Home when more than one thing needs you (Kasra, 2026-12-11).
// Up to three to-dos sit in a stack you swipe left and right, one card
// visible at a time, with dots underneath. More than three: "See all"
// opens a sheet with every to-do as a row.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ListSection, Row, Sheet, cn } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { NextStepCard, type CardProps } from "./NextStepCard";
import { useWide } from "@/lib/use-wide";

export type Todo = CardProps & {
  key: string;
  /** How it reads as a row in the See all sheet. */
  row: { title: string; sub?: string; image?: string | null; icon?: ReactNode; href?: string; onClick?: () => void };
};

const MAX = 3;

export function TurnStack({ items }: { items: Todo[] }) {
  const { t, tn } = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const wide = useWide();
  // Every card is as tall as the tallest one (flex stretch), so nothing
  // under the stack jumps while you swipe (Dec 2026 testers: "everything below hops").
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const shown = items.slice(0, MAX);
  const n = items.length;

  // Keep the dot in step with the swipe.
  function onScroll() {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    setAt(Math.max(0, Math.min(shown.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  }
  function go(i: number) {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }
  // A to-do got done and the list shrank: don't point past the end.
  useEffect(() => { if (at > shown.length - 1) setAt(Math.max(0, shown.length - 1)); }, [at, shown.length]);

  if (n === 0) return null;
  const tagged = (it: Todo, i: number): CardProps =>
    n > 1 ? { ...it, eyebrow: `${it.eyebrow ?? t("next.next")} · ${t("next.of", { i: i + 1, n })}` } : it;

  if (n === 1) return <NextStepCard {...tagged(items[0], 0)} />;

  // On a laptop there is room for all of them: the first as a card, the
  // rest as rows underneath, nothing hidden behind dots or a carousel.
  if (wide) return (
    <div className="flex flex-col gap-3">
      <NextStepCard {...tagged(items[0], 0)} />
      <ListSection title={t("home.stack.also")}>
        {items.slice(1).map(it => <TodoRow key={it.key} it={it} />)}
      </ListSection>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <div ref={scroller} onScroll={onScroll} role="region" aria-roledescription="carousel" aria-label={tn("home.need", n)}
        className="flex snap-x snap-mandatory items-stretch overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {shown.map((it, i) => (
          <div key={it.key} ref={el => { slides.current[i] = el; }} className="flex w-full shrink-0 snap-start snap-always pb-[3px] pr-[3px] [&>*]:w-full" aria-hidden={i !== at || undefined}>
            <NextStepCard {...tagged(it, i)} />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center gap-3">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label={t("home.stack.prev")}
          className="am-press hidden h-8 w-8 place-items-center rounded-pill text-fg-2 hover:bg-sunken disabled:opacity-30 sm:grid">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <span className="flex items-center gap-2.5">
          {shown.map((it, i) => (
            <button key={it.key} type="button" onClick={() => go(i)} aria-label={t("next.of", { i: i + 1, n })} aria-current={i === at || undefined}
              className="group -m-2 grid h-8 place-items-center px-2">
              <span className={cn("block h-2 rounded-pill transition-all duration-200", i === at ? "w-6 bg-ink" : "w-2 bg-line-strong group-hover:bg-fg-3")} />
            </button>
          ))}
          {/* One dot per thing, so "1 of 4" shows 4 dots; the ones past the
              stack are hollow: they're in "See all", the button beside them. */}
          {items.slice(MAX).map(it => (
            <span key={it.key} aria-hidden className="block h-2 w-2 rounded-pill border-hair border-line-strong" />
          ))}
        </span>
        <button type="button" onClick={() => go(at + 1)} disabled={at === shown.length - 1} aria-label={t("home.stack.next")}
          className="am-press hidden h-8 w-8 place-items-center rounded-pill text-fg-2 hover:bg-sunken disabled:opacity-30 sm:grid">
          <ChevronRight size={18} aria-hidden />
        </button>
        {n > MAX && (
          <button type="button" onClick={() => setAll(true)}
            className="am-press rounded-pill border-hair border-line bg-surface px-3 py-1 font-ui text-label font-semibold text-fg hover:border-ink">
            {t("home.stack.all", { n })}
          </button>
        )}
      </div>

      {n > MAX && (
        <Sheet open={all} onClose={() => setAll(false)} title={tn("home.need", n)}>
          <ListSection>
            {items.map(it => <TodoRow key={it.key} it={it} onPick={() => setAll(false)} />)}
          </ListSection>
        </Sheet>
      )}
    </div>
  );
}

function TodoRow({ it, onPick }: { it: Todo; onPick?: () => void }) {
  return (
    <Row title={it.row.title} sub={it.row.sub}
      lead={it.row.image !== undefined
        ? <span className="block h-12 w-10 overflow-hidden border-hair border-line bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {it.row.image && <img src={it.row.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />}
          </span>
        : <span aria-hidden className="grid h-10 w-10 place-items-center rounded-control bg-mango-soft text-fg">{it.row.icon}</span>}
      {...(it.row.href ? { href: it.row.href } : { onClick: () => { onPick?.(); it.row.onClick?.(); } })} />
  );
}
