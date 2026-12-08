"use client";
// A project as a card (handoff CU-PROJECTS): new offers, name, one line,
// the first gathered works with who made them, and one button.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/components/ui";
import { type ProjectView, kindKey, projectHref } from "@/lib/projects";
import { useT } from "@/lib/i18n";
import { shortDay } from "@/lib/format";
import { offersOf } from "../home/CuratorHome";

const short = (n?: string | null) => {
  const p = (n || "").trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0] || "";
};

export function ProjectCard({ p }: { p: ProjectView }) {
  const { t, tn, locale } = useT();
  const router = useRouter();
  const offers = offersOf(p).length;
  const kind = t(`cu.kind.${kindKey(p)}` as Parameters<typeof t>[0]);
  const where = p.online ? t("cu.online") : p.place ? p.place.split(",")[0] : null;
  const opens = p.starts_on ? t("cu.opens_on", { date: shortDay(p.starts_on, locale) }) : null;
  const want = p.looking_for?.count;
  const line = [kind, where, opens, want ? tn("cu.picked", p.works.filter(w => w.step !== "offered").length, { want }) : null].filter(Boolean).join(" · ");
  const tiles = p.works.filter(w => w.images?.length).slice(0, 3);
  const draft = p.works.length === 0 && offers === 0;

  if (draft) {
    return (
      <Link href={projectHref(p.id)} className={cn("am-press flex flex-col gap-1 rounded-card border-hair border-line bg-surface p-5 hover:border-ink", p.status === "done" && "opacity-70")}>
        <span className="font-display text-h2 leading-tight text-fg">{p.title}</span>
        <span className="font-ui text-body-sm text-fg-2">{[kind, p.status === "done" ? t("cu.finished") : t("cu.draft_line")].join(" · ")}</span>
      </Link>
    );
  }
  return (
    <div className={cn("flex flex-col gap-3 rounded-card bg-surface p-5", offers ? "border-outline border-ink shadow-hard-2" : "border-hair border-line", p.status === "done" && "opacity-70")}>
      <Link href={projectHref(p.id)} className="am-press flex flex-col gap-1">
        {offers > 0 && <span className="w-fit rounded-pill bg-mango px-2.5 py-0.5 font-ui text-caption font-bold text-on-mango">{tn("cu.new_offers", offers)}</span>}
        <span className="font-display text-h2 leading-tight text-fg">{p.title}</span>
        <span className="font-ui text-body-sm text-fg-2">{line}</span>
      </Link>
      {tiles.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {tiles.map(w => (
            <li key={w.deal.id + w.id} className="flex flex-col gap-1">
              <span className="block aspect-square overflow-hidden rounded-control bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={w.images![0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </span>
              <span className="truncate font-ui text-caption font-semibold text-fg">{short(w.deal.other?.full_name)}</span>
            </li>
          ))}
        </ul>
      )}
      {p.status !== "done" && (
        <button type="button" onClick={() => router.push(projectHref(p.id))}
          className={cn("am-press h-12 w-full rounded-control border-outline border-ink font-ui text-control font-bold", offers ? "bg-mango text-on-mango shadow-hard-1" : "bg-surface text-fg")}>
          {offers ? t("cu.pick") : t("cu.open")}
        </button>
      )}
    </div>
  );
}
