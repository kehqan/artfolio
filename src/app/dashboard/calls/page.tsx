"use client";
// Open calls: open calls, grants, residencies and prizes, checked by the
// Artomango team. Soonest deadline first. One tap puts the deadline (and a
// to-do a week before) in the Planner. Admins add and change calls here.
import { safeHref } from "@/lib/safe-url";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck, CalendarPlus, ExternalLink, Megaphone, Pencil, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Alert, Badge, Button, Card, Chip, EmptyState, PageHeader, Skeleton, buttonClasses, cn } from "@/components/ui";
import { CallEditor } from "@/components/calls/CallEditor";
import { useJourney } from "@/components/journey/JourneyProvider";
import {
  type OpenCall, KINDS, addToPlanner, closesLine, daysLeft, isNear, isNew,
  kindName, kindPlural, loadCalls, loadSaved, regionName, removeFromPlanner, todayIso,
} from "@/lib/open-calls";
import { useT } from "@/lib/i18n";

type Filter = "all" | "near" | OpenCall["kind"];

export default function OpenCallsPage() {
  const { toast } = useJourney();
  const { t, locale } = useT();
  const [me, setMe] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [calls, setCalls] = useState<OpenCall[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<OpenCall | "new" | null>(null);

  async function load() {
    const sb = createClient();
    const { data: { session } } = await sb.auth.getSession();
    const uid = session?.user.id || null;
    setMe(uid);
    const [list, isAdm, sv] = await Promise.all([
      loadCalls(sb),
      sb.rpc("is_admin").then(r => !!r.data, () => false),
      uid ? loadSaved(sb, uid) : Promise.resolve({}),
    ]);
    setAdmin(isAdm);
    if (!list) { setMissing(true); setCalls([]); return; }
    // Admins also see drafts and closed calls, to tidy them up.
    setCalls(isAdm ? ((await loadCalls(sb, { all: true })) || list) : list);
    setSaved(sv);
  }
  useEffect(() => { load(); }, []);

  const today = todayIso();
  const open = useMemo(() => (calls || []).filter(c => admin || (c.published && c.deadline >= today)), [calls, admin, today]);
  const shown = useMemo(() => open.filter(c => filter === "all" || (filter === "near" ? isNear(c) : c.kind === filter)), [open, filter]);
  const groups = useMemo(() => {
    const g: [string, OpenCall[]][] = [[t("oc.g_soon"), []], [t("oc.g_later"), []], [t("oc.g_closed"), []]];
    shown.forEach(c => {
      if (c.deadline < today || !c.published) g[2][1].push(c);
      else if (daysLeft(c.deadline, today) <= 14) g[0][1].push(c);
      else g[1][1].push(c);
    });
    return g.filter(([, l]) => l.length);
  }, [shown, today, t]);
  const newCount = open.filter(c => c.published && isNew(c)).length;

  async function toggle(c: OpenCall) {
    if (!me) return;
    const sb = createClient();
    setBusy(c.id);
    if (saved[c.id]) {
      await removeFromPlanner(sb, me, c, saved[c.id]);
      setSaved(s => { const n = { ...s }; delete n[c.id]; return n; });
      toast({ title: t("oc.removed") });
    } else {
      const id = await addToPlanner(sb, me, c, locale);
      if (id) {
        setSaved(s => ({ ...s, [c.id]: id }));
        toast({ title: t("oc.added"), body: t("oc.added_body"), action: { label: t("oc.open_cal"), href: "/dashboard/calendar" } });
      } else toast({ title: t("oc.failed"), tone: "plain" });
    }
    setBusy(null);
  }

  const chips: { key: Filter; name: string }[] = [
    { key: "all", name: t("oc.all") }, { key: "near", name: t("oc.near") },
    ...KINDS.map(k => ({ key: k.key as Filter, name: kindPlural(k.key, locale) })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("oc.title")}
        description={t("oc.desc")}
        actions={admin ? <Button variant="primary" onClick={() => setEditing("new")}><Plus size={15} aria-hidden /> {t("oc.add")}</Button> : undefined}
      />

      {missing && <Alert tone="info">{t("oc.off")} {admin ? t("oc.off_admin") : t("oc.off_soon")}</Alert>}

      {calls && open.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t("ex.show")}>
          {chips.map(c => <Chip key={c.key} selected={filter === c.key} onClick={() => setFilter(c.key)}>{c.name}</Chip>)}
        </div>
      )}

      {!calls ? (
        <div className="flex flex-col gap-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-36 w-full rounded-card" />)}</div>
      ) : !missing && !open.length ? (
        <EmptyState icon={<Megaphone size={22} aria-hidden />} title={t("oc.none")}
          description={admin ? t("oc.none_admin") : t("oc.none_body")}
          action={admin
            ? <Button variant="primary" onClick={() => setEditing("new")}><Plus size={15} aria-hidden /> {t("oc.add")}</Button>
            : <Link href="/dashboard/places" className={buttonClasses("secondary")}>{t("oc.see_places")}</Link>} />
      ) : !shown.length ? (
        <p className="font-ui text-body-sm text-fg-3">{t("oc.no_filter")} <button type="button" className="font-semibold text-fg underline underline-offset-2" onClick={() => setFilter("all")}>{t("oc.show_all")}</button></p>
      ) : (
        <>
          {newCount > 0 && <p className="font-ui text-body-sm font-semibold text-fg">{t("oc.new_week", { n: newCount })}</p>}
          {groups.map(([name, list]) => (
            <section key={name} className="flex flex-col gap-3">
              <h2 className="font-display text-h3 leading-tight text-fg">{name}</h2>
              <ul className="grid gap-3 lg:grid-cols-2">
                {list.map(c => (
                  <li key={c.id}>
                    <CallCard c={c} today={today} saved={!!saved[c.id]} busy={busy === c.id} canSave={!!me}
                      onToggle={() => toggle(c)} onEdit={admin ? () => setEditing(c) : undefined} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <p className="font-ui text-caption text-fg-3">
        {t("oc.footer")}
      </p>

      {editing && <CallEditor call={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function CallCard({ c, today, saved, busy, canSave, onToggle, onEdit }: {
  c: OpenCall; today: string; saved: boolean; busy: boolean; canSave: boolean; onToggle: () => void; onEdit?: () => void;
}) {
  const { t, locale } = useT();
  const left = daysLeft(c.deadline, today);
  const soon = left >= 0 && left <= 7;
  const where = [c.place, regionName(c.region, locale)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" · ");
  return (
    <Card padding="lg" className={cn("flex h-full flex-col gap-3", !c.published && "opacity-60")}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{kindName(c.kind, locale)}</Badge>
        {isNew(c) && c.published && <Badge tone="mango">{t("oc.new")}</Badge>}
        {!c.published && <Badge tone="neutral">{t("oc.hidden")}</Badge>}
        <span className={cn("ml-auto font-ui text-label font-semibold tabular-nums", soon ? "text-bad" : "text-fg-2")}>{closesLine(c.deadline, today, locale)}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-h3 leading-tight text-fg">{c.title}</h3>
        <p className="font-ui text-body-sm text-fg-3">{[c.organizer, where].filter(Boolean).join(" · ")}</p>
      </div>
      {c.summary && <p className="line-clamp-3 font-ui text-body-sm text-fg-2">{c.summary}</p>}
      {(c.award || c.fee) && (
        <p className="font-ui text-body-sm text-fg">{[c.award, c.fee].filter(Boolean).join(" · ")}</p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {canSave && (
          <Button size="sm" variant={saved ? "ghost" : "secondary"} disabled={busy} onClick={onToggle} aria-pressed={saved}>
            {saved ? <><CalendarCheck size={14} aria-hidden /> {t("oc.in_cal")}</> : <><CalendarPlus size={14} aria-hidden /> {t("oc.add_cal")}</>}
          </Button>
        )}
        <a href={safeHref(c.url)} target="_blank" rel="noopener noreferrer" className={buttonClasses("ghost", "sm")}>
          {t("oc.read")} <ExternalLink size={13} aria-hidden />
        </a>
        {onEdit && <Button size="sm" variant="ghost" className="ml-auto" onClick={onEdit} aria-label={t("oc.change", { title: c.title })}><Pencil size={14} aria-hidden /></Button>}
      </div>
    </Card>
  );
}
