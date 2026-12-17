"use client";
// Calendar (handoff AR-CAL): replaces the Planner and its to-dos. A week
// strip with dots on busy days, then one agenda: hang dates from deals,
// open-call deadlines, shows and your own dates, each with a small tag.
// "Add" opens a sheet; nothing here is another menu.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, ButtonLink, Field, Input, NeverEmpty, Sheet, Skeleton, cn } from "@/components/ui";
import { useJourney } from "@/components/journey/JourneyProvider";
import { localDay } from "@/lib/dates";
import { TIME_ZONE } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { useKept, useRefresh } from "@/lib/kept";
import { EventSheet, type CalItem } from "@/components/calendar/EventSheet";

// Every date opens (EventSheet): where, which works, the deal, a bring-list.
type Item = CalItem;

/** Dates a signed agreement wrote ("🔧 Installation: …"), in plain words. */
const CONTRACT: [RegExp, MessageKey][] = [
  [/^\S*\s*Installation:\s*/i, "cal.c.install"], [/^\S*\s*Deinstall:\s*/i, "cal.c.deinstall"],
  [/^\S*\s*Opening:\s*/i, "cal.c.opening"], [/^\S*\s*Deposit Due:\s*/i, "cal.c.deposit"],
  [/^\S*\s*Final Payment:\s*/i, "cal.c.final"],
];
function contractTitle(raw: string, t: (k: MessageKey, v?: Record<string, string>) => string): { title: string; hang: boolean } {
  for (const [re, k] of CONTRACT) if (re.test(raw)) return { title: t(k, { title: raw.replace(re, "").trim() }), hang: k === "cal.c.install" };
  const m = raw.replace(/^\S*\s*/, "").match(/^(.*) — (Starts|Ends)$/);
  if (m) return { title: t(m[2] === "Starts" ? "cal.c.starts" : "cal.c.ends", { title: m[1] }), hang: false };
  return { title: raw, hang: false };
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const mondayOf = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return addDays(iso, -((d.getUTCDay() + 6) % 7));
};

function tagOf(e: { source?: string | null; type?: string | null }): Item["tag"] {
  const src = (e.source || "").toLowerCase(), type = (e.type || "").toLowerCase();
  if (src === "deal" || src === "contract") return "deal";
  if (src === "open_call" || type === "deadline" || type === "scene") return "call";
  if (src === "public" || type === "exhibition") return "show";
  if (src === "pool") return "place";
  return "mine";
}

export default function CalendarPage() {
  const { t, locale } = useT();
  const { toast, later } = useJourney();
  const today = localDay();
  // Kept across tab switches (lib/kept).
  const [me, setMe] = useKept<string | null>("cal:me", null);
  const [kept, setItems] = useKept<Item[] | null>("cal:items", null);
  // Agreement dates keep the words the agreement wrote; they are put into the
  // reader's language here, so a language switch never leaves them behind.
  const items = useMemo(() => kept && kept.map(i => i.kind === "contract" ? { ...i, title: contractTitle(i.title, t).title } : i), [kept, t]);
  const [week, setWeek] = useState(mondayOf(today));
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const [opened, setOpened] = useState<Item | null>(null);
  // Swipe the week strip sideways to change week.
  const swipeX = useRef<number | null>(null);
  const [slide, setSlide] = useState<"l" | "r" | null>(null);
  const moveWeek = (n: number) => { setSlide(n > 0 ? "l" : "r"); setWeek(w => addDays(w, n * 7)); };

  const load = useCallback(async () => {
    const sb = createClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;
    setMe(user.id);
    const from = addDays(today, -7);
    const [{ data: ev }, { data: tk }, { data: ce }] = await Promise.all([
      sb.from("calendar_events").select("id,title,type,start_date,end_date,start_time,all_day,location,source,description")
        .eq("user_id", user.id).or(`start_date.gte.${from},end_date.gte.${from}`).order("start_date", { ascending: true }).limit(200),
      sb.from("tasks").select("id,title,due_date,status").eq("user_id", user.id).neq("status", "done")
        .not("due_date", "is", null).gte("due_date", from).order("due_date", { ascending: true }).limit(100),
      // Hang days and openings from signed agreements live in their own table.
      sb.from("contract_calendar_events").select("id,contract_id,event_type,title,date")
        .eq("user_id", user.id).gte("date", from).order("date", { ascending: true }).limit(100),
    ]);
    const list: Item[] = [
      ...((ev || []) as any[]).map(e => ({ id: e.id, kind: "event" as const, title: e.title, day: e.start_date, end: e.end_date && e.end_date > e.start_date ? e.end_date : null, time: e.all_day ? null : (e.start_time || "").slice(0, 5) || null, where: e.location, tag: tagOf(e), note: e.description || null })),
      ...((ce || []) as any[]).map(e => ({ id: e.id, kind: "contract" as const, title: e.title || "", hang: contractTitle(e.title || "", t).hang, day: e.date, time: null, where: null, tag: "deal" as const, contractId: e.contract_id })),
      ...((tk || []) as any[]).map(x => ({ id: x.id, kind: "task" as const, title: x.title, day: x.due_date, time: null, where: null, tag: "todo" as const })),
    ].sort((a, b) => (a.day + (a.time || "")).localeCompare(b.day + (b.time || "")));
    setItems(list);
  }, [today, setMe, setItems]);
  useRefresh("cal", load);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  // A date over several days marks every day it covers (up to two months).
  const busy = useMemo(() => {
    const s = new Set<string>();
    (items || []).forEach(i => { let d = i.day; for (let n = 0; n < 62; n++) { s.add(d); if (!i.end || d >= i.end) break; d = addDays(d, 1); } });
    return s;
  }, [items]);
  const covers = (i: Item, d: string) => i.day <= d && d <= (i.end || i.day);
  const upcoming = useMemo(() => (items || []).filter(i => (i.end || i.day) >= day), [items, day]);
  const onDay = upcoming.filter(i => covers(i, day));

  const lc = locale === "cs" ? "cs-CZ" : "en-GB";
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lc, { ...o, timeZone: TIME_ZONE }).format(new Date(`${iso}T12:00:00Z`));
  const month = fmt(days[3], { month: "long" });

  async function remove(i: Item) {
    setItems(list => list && list.filter(x => x.id !== i.id));
    later({
      title: t("cal.deleted"), body: i.title,
      commit: async () => {
        const sb = createClient();
        if (i.kind === "task") await sb.from("tasks").delete().eq("id", i.id).eq("user_id", me!);
        else await sb.from("calendar_events").delete().eq("id", i.id).eq("user_id", me!);
      },
      undo: () => load(),
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5">
      <header className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h1 className="min-w-0"><button type="button" onClick={() => setMonthOpen(true)} aria-haspopup="dialog"
            className="am-press flex min-w-0 items-center gap-1 truncate font-display text-h1 capitalize leading-none text-fg sm:text-display">
            <span className="truncate">{month}</span><ChevronDown size={22} aria-hidden className="shrink-0 text-fg-2" />
          </button></h1>
          <button type="button" aria-label={t("cal.prev")} onClick={() => moveWeek(-1)}
            className="am-press ml-2 grid h-10 w-10 place-items-center rounded-pill text-fg-2 hover:bg-sunken hover:text-fg"><ChevronLeft size={22} aria-hidden /></button>
          <button type="button" aria-label={t("cal.next")} onClick={() => moveWeek(1)}
            className="am-press grid h-10 w-10 place-items-center rounded-pill text-fg-2 hover:bg-sunken hover:text-fg"><ChevronRight size={22} aria-hidden /></button>
        </div>
        <Button variant="secondary" className="am-press shrink-0 shadow-hard-1" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> <span className="sr-only sm:not-sr-only">{t("cal.add")}</span>
        </Button>
      </header>

      {/* Week strip */}
      <ol key={week} aria-label={month}
        onPointerDown={e => { swipeX.current = e.clientX; }}
        onPointerUp={e => { const s0 = swipeX.current; swipeX.current = null; if (s0 == null) return; const dx = e.clientX - s0; if (Math.abs(dx) > 48) moveWeek(dx < 0 ? 1 : -1); }}
        className={cn("grid touch-pan-y grid-cols-7 gap-1", slide === "l" && "am-push-in", slide === "r" && "am-push-back")}>
        {days.map(d => {
          const on = d === day;
          return (
            <li key={d}>
              <button type="button" onClick={() => setDay(d)} aria-pressed={on}
                className={cn("am-press flex w-full flex-col items-center gap-1 rounded-control border-outline py-2.5 transition-colors duration-fast",
                  on ? "border-ink bg-mango" : "border-transparent hover:bg-sunken")}>
                <span className={cn("font-ui text-caption font-semibold uppercase", on ? "text-on-mango" : "text-fg-3")}>{fmt(d, { weekday: "narrow" })}</span>
                <span className={cn("font-display text-h2 leading-none", d === today && !on ? "text-fg underline decoration-mango decoration-4 underline-offset-4" : "text-fg")}>{Number(d.slice(8))}</span>
                <span aria-hidden className={cn("h-1.5 w-1.5 rounded-pill", busy.has(d) ? "bg-ink" : "bg-transparent")} />
              </button>
            </li>
          );
        })}
      </ol>

      {items === null ? (
        <div className="flex flex-col gap-3">{[0, 1, 2].map(i => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : upcoming.length === 0 ? (
        <NeverEmpty title={t("cal.empty_title")} body={t("cal.empty_body")}
          action={<Button variant="primary" className="am-press" onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> {t("cal.add")}</Button>}
          secondary={<ButtonLink href="/dashboard/places" variant="secondary" className="am-press">{t("cal.find_calls")}</ButtonLink>} />
      ) : (
        <section className="am-tab-in flex flex-col" key={day}>
          {onDay.length === 0 && (
            <p className="pb-2 font-ui text-body-sm text-fg-3">{t("cal.nothing_day", { day: fmt(day, { weekday: "long", day: "numeric", month: locale === "cs" ? "numeric" : "short" }) })}</p>
          )}
          <ul className="am-stagger flex flex-col">
            {upcoming.slice(0, 40).map(i => (
              <li key={`${i.kind}-${i.id}`} className="group flex items-start gap-4 border-b-hair border-line py-4">
                <button type="button" onClick={() => setOpened(i)} aria-haspopup="dialog" className="am-press flex min-w-0 flex-1 items-start gap-4 text-left">
                <span className="flex w-14 shrink-0 flex-col">
                  <span className="font-display text-h1 leading-none text-fg">{Number(i.day.slice(8))}</span>
                  <span className="font-ui text-caption font-semibold uppercase text-fg-3">
                    {i.day.slice(0, 7) === days[3].slice(0, 7) ? fmt(i.day, { weekday: "short" }) : fmt(i.day, { month: "short" })}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-ui text-body font-semibold text-fg">{i.title}</span>
                  {(i.where || i.time || i.end) && <span className="font-ui text-body-sm text-fg-3">{[i.end ? t("cal.until", { date: fmt(i.end, { day: "numeric", month: "short" }) }) : null, i.where, i.time].filter(Boolean).join(" · ")}</span>}
                </span>
                </button>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-pill bg-sunken px-2.5 py-0.5 font-ui text-caption font-semibold text-fg-2">{t(`cal.tag.${i.tag}` as MessageKey)}</span>
                  {(i.tag === "mine" || i.tag === "todo") && (
                    <button type="button" onClick={() => remove(i)} className="font-ui text-caption text-fg-3 transition-opacity hover:text-bad focus:opacity-100 group-hover:opacity-100 lg:opacity-0">{t("cal.delete")}</button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <MonthSheet open={monthOpen} onClose={() => setMonthOpen(false)} anchor={days[3]} busy={busy} today={today} selected={day} fmt={fmt}
        onPick={d => { setDay(d); setWeek(mondayOf(d)); setSlide(null); setMonthOpen(false); }} />
      <EventSheet item={opened} me={me} onClose={() => setOpened(null)} onDelete={i => { setOpened(null); remove(i); }} />
      <AddSheet open={adding} onClose={() => setAdding(false)} me={me} defaultDay={day}
        onSaved={() => { setAdding(false); toast({ title: t("cal.saved"), tone: "ok" }); load(); }} />
    </div>
  );
}

function AddSheet({ open, onClose, me, defaultDay, onSaved }: { open: boolean; onClose: () => void; me: string | null; defaultDay: string; onSaved: () => void }) {
  const { t } = useT();
  const [f, setF] = useState({ title: "", day: defaultDay, end: "", time: "", where: "" });
  const [many, setMany] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF({ title: "", day: defaultDay, end: "", time: "", where: "" }); setMany(false); setErr(""); } }, [open, defaultDay]);

  async function save() {
    if (!f.title.trim()) { setErr(t("cal.need_title")); return; }
    if (!me) return;
    setBusy(true);
    const { error } = await createClient().from("calendar_events").insert({
      user_id: me, title: f.title.trim().slice(0, 200), type: "personal", source: "private", is_public: false,
      start_date: f.day, end_date: many && f.end && f.end > f.day ? f.end : null,
      all_day: !f.time, start_time: f.time || null, location: f.where.trim() || null,
    });
    setBusy(false);
    if (error) { setErr(t("common.try_again")); return; }
    onSaved();
  }

  return (
    <Sheet open={open} onClose={onClose} title={t("cal.new")}
      footer={<Button variant="primary" className="am-press w-full sm:w-auto" onClick={save} disabled={busy}>{busy ? t("common.one_moment") : t("cal.save")}</Button>}>
      <div className="flex flex-col gap-4">
        <Field label={t("cal.f.title")} error={err || undefined}>{p => <Input {...p} value={f.title} maxLength={200} placeholder={t("cal.f.title_ph")} onChange={e => setF(v => ({ ...v, title: e.target.value }))} />}</Field>
        <div className="flex gap-2" role="group" aria-label={t("cal.f.length")}>
          {([false, true] as const).map(m => (
            <button key={String(m)} type="button" aria-pressed={many === m} onClick={() => { setMany(m); if (m && !f.end) setF(v => ({ ...v, end: addDays(v.day, 1) })); }}
              className={cn("am-press h-10 rounded-pill border-outline px-4 font-ui text-label font-bold", many === m ? "border-ink bg-ink text-on-inverse" : "border-line-strong bg-surface text-fg-2")}>
              {t(m ? "cal.f.days" : "cal.f.one_day")}
            </button>
          ))}
        </div>
        {many ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("cal.f.from")}>{p => <Input {...p} type="date" value={f.day} onChange={e => setF(v => ({ ...v, day: e.target.value || defaultDay, end: v.end && v.end <= (e.target.value || defaultDay) ? addDays(e.target.value || defaultDay, 1) : v.end }))} />}</Field>
            <Field label={t("cal.f.to")}>{p => <Input {...p} type="date" min={addDays(f.day, 1)} value={f.end} onChange={e => setF(v => ({ ...v, end: e.target.value }))} />}</Field>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("cal.f.date")}>{p => <Input {...p} type="date" value={f.day} onChange={e => setF(v => ({ ...v, day: e.target.value || defaultDay }))} />}</Field>
            <Field label={t("cal.f.time")}>{p => <Input {...p} type="time" value={f.time} onChange={e => setF(v => ({ ...v, time: e.target.value }))} />}</Field>
          </div>
        )}
        <Field label={t("cal.f.where")}>{p => <Input {...p} value={f.where} maxLength={200} placeholder={t("cal.f.where_ph")} onChange={e => setF(v => ({ ...v, where: e.target.value }))} />}</Field>
      </div>
    </Sheet>
  );
}

/** Tap the month name: the month drops in as a sheet, not another page (AR-CAL). */
function MonthSheet({ open, onClose, anchor, busy, today, selected, fmt, onPick }: {
  open: boolean; onClose: () => void; anchor: string; busy: Set<string>; today: string; selected: string;
  fmt: (iso: string, o: Intl.DateTimeFormatOptions) => string; onPick: (d: string) => void;
}) {
  const { t } = useT();
  const [first, setFirst] = useState(anchor.slice(0, 8) + "01");
  useEffect(() => { if (open) setFirst(anchor.slice(0, 8) + "01"); }, [open, anchor]);
  const shift = (n: number) => { const d = new Date(`${first}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setFirst(d.toISOString().slice(0, 8) + "01"); };
  const start = mondayOf(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const rows = cells[35].slice(0, 7) === first.slice(0, 7) ? 6 : 5;
  return (
    <Sheet open={open} onClose={onClose} title={
      <span className="flex items-center justify-between gap-2">
        <span className="capitalize">{fmt(first, { month: "long", year: "numeric" })}</span>
        <span className="flex gap-1">
          <button type="button" onClick={() => shift(-1)} aria-label={t("cal.prev_month")} className="am-press grid h-9 w-9 place-items-center rounded-pill text-fg-2 hover:bg-sunken"><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" onClick={() => shift(1)} aria-label={t("cal.next_month")} className="am-press grid h-9 w-9 place-items-center rounded-pill text-fg-2 hover:bg-sunken"><ChevronRight size={20} aria-hidden /></button>
        </span>
      </span>}>
      <div key={first} className="am-tab-in grid grid-cols-7 gap-1 pb-2 text-center">
        {cells.slice(0, 7).map(d => <span key={"h" + d} className="pb-1 font-ui text-caption font-semibold uppercase text-fg-3">{fmt(d, { weekday: "narrow" })}</span>)}
        {cells.slice(0, rows * 7).map(d => {
          const inMonth = d.slice(0, 7) === first.slice(0, 7);
          const on = d === selected;
          return (
            <button key={d} type="button" onClick={() => onPick(d)} aria-pressed={on}
              className={cn("am-press flex h-12 flex-col items-center justify-center gap-0.5 rounded-control border-outline transition-colors duration-fast",
                on ? "border-ink bg-mango" : "border-transparent hover:bg-sunken", !inMonth && "opacity-35")}>
              <span className={cn("font-display text-h3 leading-none", d === today && !on && "underline decoration-mango decoration-4 underline-offset-4")}>{Number(d.slice(8))}</span>
              <span aria-hidden className={cn("h-1 w-1 rounded-pill", busy.has(d) ? "bg-ink" : "bg-transparent")} />
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
