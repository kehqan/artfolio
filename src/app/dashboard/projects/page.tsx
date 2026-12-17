"use client";
// Projects (handoff CU-PROJECTS): every show, event and collection a curator
// is gathering art for, one card each, newest offers first.
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NeverEmpty, Skeleton, useSheet } from "@/components/ui";
import { NewProjectSheet } from "./NewProjectSheet";
import { type ProjectView, loadProjects } from "@/lib/projects";
import { ProjectCard } from "./ProjectCard";
import { offersOf } from "../home/CuratorHome";
import { useT } from "@/lib/i18n";
import { useKept, useRefresh } from "@/lib/kept";

export default function ProjectsPage() {
  const { t } = useT();
  const [projects, setProjects] = useKept<ProjectView[] | null>("projects:list", null);
  const [off, setOff] = useState(false);
  const sheet = useSheet("new");

  useRefresh("projects", () => {
    const sb = createClient();
    return sb.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const list = await loadProjects(sb, user.id);
      if (!list) { setOff(true); setProjects([]); return; }
      setProjects(list);
    });
  });

  const live = (projects || []).filter(p => p.status !== "done").sort((a, b) => offersOf(b).length - offersOf(a).length);
  const done = (projects || []).filter(p => p.status === "done");

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex items-start justify-between gap-3 pt-2">
        <h1 className="font-display text-display leading-none text-fg">{t("cu.title")}</h1>
        <button type="button" onClick={sheet.show} className="am-press inline-flex h-12 shrink-0 items-center gap-2 rounded-control border-outline border-ink bg-surface px-4 font-ui text-control font-bold text-fg shadow-hard-1 hover:bg-sunken">
          <Plus size={18} aria-hidden /> {t("cu.new")}
        </button>
      </header>

      {off && <p role="alert" className="font-ui text-body-sm text-warn">{t("cu.off")}</p>}

      {projects === null ? (
        <div className="flex flex-col gap-4">{[0, 1].map(i => <Skeleton key={i} className="h-64 rounded-card" />)}</div>
      ) : projects.length === 0 ? (
        <NeverEmpty exampleLabel={t("common.example")}
          example={<div className="flex flex-col gap-1 pr-16"><span className="font-display text-h3 text-fg">{t("pw.example_title")}</span><span className="font-ui text-body-sm text-fg-3">{t("cu.example_line")}</span></div>}
          title={t("cu.first")} body={t("cu.first_line")}
          action={<button type="button" onClick={sheet.show} className="am-press inline-flex h-12 items-center gap-2 rounded-control border-outline border-ink bg-mango px-5 font-ui text-control font-bold text-on-mango shadow-hard-1"><Plus size={16} aria-hidden /> {t("cu.first_cta")}</button>} />
      ) : (
        <>
          <ul className="am-stagger flex flex-col gap-4">
            {live.map(p => <li key={p.id}><ProjectCard p={p} /></li>)}
          </ul>
          {done.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer list-none font-ui text-label font-semibold text-fg-2 hover:text-fg">{t("cu.finished_n", { n: done.length })}</summary>
              <ul className="mt-3 flex flex-col gap-3">{done.map(p => <li key={p.id}><ProjectCard p={p} /></li>)}</ul>
            </details>
          )}
        </>
      )}
      <NewProjectSheet open={sheet.open} onClose={sheet.hide} />
    </div>
  );
}
