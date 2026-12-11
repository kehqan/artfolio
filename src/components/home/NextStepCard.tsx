"use client";
// The one thing to do now, at the top of Home (handoff AR-HOME). A picture
// of the work, a "Your turn · 1 of 2" tag, one title, one line and one wide
// button. An optional quiet progress line underneath.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

export type StepAction = { label: string; href?: string; onClick?: () => void; busy?: boolean };
export type Progress = { label: string; done: boolean }[];

export type CardProps = {
  eyebrow?: string; title: string; line?: ReactNode; primary?: StepAction; secondary?: StepAction;
  image?: string | null; icon?: ReactNode; progress?: Progress; tone?: "plain" | "mango";
};

/** When the step changes (one is done, the next arrives) the old card slides
 *  away to the left and the new one comes in from the right. */
export function NextStepCard(props: CardProps) {
  const [shown, setShown] = useState(props);
  const [phase, setPhase] = useState<"first" | "out" | "in">("first");
  const key = `${props.eyebrow}|${props.title}`;
  const last = useRef(key);
  useEffect(() => {
    if (key === last.current) { setShown(props); return; }
    last.current = key;
    setPhase("out");
    const t = setTimeout(() => { setShown(props); setPhase("in"); }, 180);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, props]);
  return <Card {...shown} motion={phase === "out" ? "am-turn-out" : phase === "in" ? "am-turn-in" : "am-tab-in"} />;
}

function Card({ eyebrow, title, line, primary, secondary, image, icon, progress, tone = "plain", motion }: CardProps & { motion: string }) {
  const { t } = useT();
  const doneCount = progress?.filter(p => p.done).length ?? 0;
  const nextIdx = progress?.findIndex(p => !p.done) ?? -1;
  const tag = eyebrow ?? t("next.next");
  return (
    <section aria-label={tag}
      className={cn(motion, "flex h-full w-full flex-col gap-5 rounded-card border-outline border-ink bg-surface p-5 shadow-hard-2 sm:p-6")}>
      <div className="flex items-start gap-4">
        {image !== undefined ? (
          <span className="h-[88px] w-[72px] shrink-0 overflow-hidden rounded-control border-hair border-line bg-sunken">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image && <img loading="lazy" decoding="async" src={image} alt="" className="h-full w-full object-cover" />}
          </span>
        ) : icon ? (
          <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-control bg-mango-soft text-fg">{icon}</span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className={cn("w-fit rounded-pill px-2.5 py-0.5 font-ui text-caption font-bold",
            tone === "mango" ? "bg-mango text-on-mango" : "bg-sunken text-fg-2")}>{tag}</span>
          <h2 className="font-display text-h2 leading-tight text-fg">{title}</h2>
          {line && <div className="font-ui text-body-sm text-fg-2">{line}</div>}
        </div>
      </div>
      {(primary || secondary) && (
        <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center">
          {primary && <Act a={primary} variant="primary" />}
          {secondary && <Act a={secondary} variant="secondary" />}
        </div>
      )}
      {progress && progress.length > 0 && (
        <div className="flex flex-col gap-2 border-t-hair border-line pt-3 sm:flex-row sm:items-center sm:gap-4">
          <span className="shrink-0 font-ui text-caption font-semibold tabular-nums text-fg-2">{t("next.of", { i: doneCount, n: progress.length })}</span>
          <ol className="flex flex-1 flex-wrap gap-x-4 gap-y-1.5">
            {progress.map((p, i) => (
              <li key={p.label} className="flex items-center gap-1.5 font-ui text-caption">
                <span aria-hidden className={cn("h-2 w-2 rounded-pill", p.done ? "bg-ink" : i === nextIdx ? "bg-mango ring-1 ring-ink" : "bg-line-strong")} />
                <span className={cn(p.done ? "text-fg-3 line-through decoration-1" : i === nextIdx ? "font-semibold text-fg" : "text-fg-3")}>{p.label}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function Act({ a, variant }: { a: StepAction; variant: "primary" | "secondary" }) {
  const { t } = useT();
  const cls = variant === "primary"
    ? "am-press inline-flex h-14 w-full items-center justify-center rounded-control border-outline border-ink bg-mango px-5 font-ui text-body font-bold text-on-mango shadow-hard-1 transition hover:bg-mango-hover disabled:opacity-50 sm:flex-1"
    : "am-press inline-flex h-12 w-full items-center justify-center rounded-control px-4 font-ui text-control font-semibold text-fg-2 hover:bg-sunken hover:text-fg sm:w-auto";
  return a.href
    ? <Link href={a.href} className={cls}>{a.label}</Link>
    : <button type="button" onClick={a.onClick} disabled={a.busy} className={cls}>{a.busy ? t("common.one_moment") : a.label}</button>;
}
