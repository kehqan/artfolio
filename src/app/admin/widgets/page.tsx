"use client";
// Admin › Widgets: a library of every card, note and empty page people see
// in Artomango, so the admin can see the whole variety in one place.
// Each widget is the real component (change it in the app, it changes here),
// fed made-up data from ./samples.ts. Nothing is read or saved.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Images, MapPin, Plus, RotateCcw, Store } from "lucide-react";
import AdminFrame from "../AdminFrame";
import { Avatar, ButtonLink, Chip, ListSection, NeverEmpty, Row, RowIcon, Segmented, cn } from "@/components/ui";
import { ArtistNextStep } from "@/components/home/ArtistNextStep";
import { NextStepCard } from "@/components/home/NextStepCard";
import { VenueNextDeal, SetupNext } from "@/app/dashboard/home/VenueHome";
import { CuratorNextStep } from "@/app/dashboard/home/CuratorHome";
import { DealPins } from "@/components/inbox/DealPins";
import { CalendarWidget, PlacesWidget, WeekWidget } from "@/components/home/HomeWidgets";
import { WorkStatusLine } from "@/components/works/WorkStatusLine";
import {
  ArchivedFace, CertChip, ChecklistCard, DotKey, DotRow, HoldRing, NeedsFace, Notches, PriceTag, ReservedFace, SHELL, ScanBadge, ShelfFace,
  SoldFace, SoldStamp, StageChip, StudioFace, WallFace, type Checks,
} from "@/components/works/GroupWidgets";
import { MomentCard, ToastCard } from "@/components/journey/JourneyProvider";
import { HintCard } from "@/components/journey/Hint";
import { SceneCard } from "@/app/dashboard/scene/SceneCard";
import { ProjectCard } from "@/app/dashboard/projects/ProjectCard";
import { WallArt } from "@/components/places/WallArt";
import { KeptPlaces, OpenCard } from "@/components/wish/OpenFor";
import { LocaleOverride, useT, type Locale } from "@/lib/i18n";
import { shortDay } from "@/lib/format";
import { localDay } from "@/lib/dates";
import { ARTIST_STATES, CURATOR_STATES, IMG, NEAR, OPEN_CALL, PINS, PROJECTS, SOON, VENUE_DEALS, VENUE_SETUP } from "./samples";

type Role = "artist" | "venue" | "curator" | "visitor";
const TODAY = localDay();
const ROLE_LABEL: Record<Role, string> = { artist: "Artists", venue: "Venues", curator: "Curators", visitor: "Visitors" };

const SECTIONS = [
  { id: "turn", title: "Your turn cards", line: "The one card at the top of Home. It always shows the single most important next step." },
  { id: "deals", title: "Deal reminders", line: "Deals waiting on this person, pinned at the top of Inbox with the 4-step track." },
  { id: "work", title: "Work details", line: "The line on a work's page that says where it stands, or what to add before places can say yes." },
  { id: "groups", title: "Works groups", line: "Each group on Works is its own widget, folded; opened, every work shows the one thing that matters in that group." },
  { id: "rows", title: "Home widgets", line: "The small widgets under the Your turn card. Each is shaped like what it is and leads to one tab." },
  { id: "cards", title: "Cards in lists", line: "How posts and projects look in their lists." },
  { id: "toasts", title: "Notes after a move", line: "A small note at the bottom after someone does something: what happened, what's next. Some have Undo." },
  { id: "moments", title: "Celebrations", line: "Shown once, at a real milestone. If it isn't the first time, a note shows instead." },
  { id: "hints", title: "Page hints", line: "A one-time line the first time someone opens a page. Got it closes it for good." },
  { id: "empty", title: "Empty pages", line: "No page is ever blank: one sentence, a faded example and one button that leads somewhere." },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

type Spec = { section: SectionId; name: string; roles: Role[]; when: string; where: string; wide?: boolean; render: () => ReactNode };

export default function WidgetsPage() {
  const [lang, setLang] = useState<Locale>("en");
  const [role, setRole] = useState<Role | "all">("all");
  const specs = useSpecs();
  const shown = specs.filter(s => role === "all" || s.roles.includes(role));
  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter(r => specs.some(s => s.roles.includes(r)));

  return (
    <AdminFrame>
      <LocaleOverride locale={lang}>
        <main className="mx-auto flex w-full max-w-[1320px] flex-col gap-8 px-4 py-8 sm:px-6">
          <header className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-display leading-none text-fg">Widgets</h1>
              <p className="max-w-[62ch] font-ui text-body text-fg-2">
                Every card, note and empty page people see in Artomango: {specs.length} in all. These are the real widgets with made-up data, so a change in the app shows here too. Nothing here is saved.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Language" value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "cs", label: "Čeština" }]} />
              <div className="flex flex-wrap gap-2" role="group" aria-label="Who sees it">
                <Chip selected={role === "all"} onClick={() => setRole("all")}>Everyone</Chip>
                {roles.map(r => <Chip key={r} selected={role === r} onClick={() => setRole(r)}>{ROLE_LABEL[r]}</Chip>)}
              </div>
            </div>
            <nav aria-label="Kinds of widget" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              {SECTIONS.map(s => {
                const n = shown.filter(x => x.section === s.id).length;
                return n ? (
                  <a key={s.id} href={`#${s.id}`} className="am-press inline-flex shrink-0 items-center gap-1.5 rounded-pill border-hair border-line bg-surface px-3 py-1.5 font-ui text-label font-semibold text-fg-2 hover:border-ink hover:text-fg">
                    {s.title} <span className="tabular-nums text-fg-3">{n}</span>
                  </a>
                ) : null;
              })}
            </nav>
          </header>

          {SECTIONS.map(sec => {
            const list = shown.filter(s => s.section === sec.id);
            if (!list.length) return null;
            return (
              <section key={sec.id} id={sec.id} className="flex scroll-mt-20 flex-col gap-4">
                <div className="flex flex-col gap-1 border-t-hair border-line pt-6">
                  <h2 className="font-display text-h1 leading-none text-fg">{sec.title}</h2>
                  <p className="max-w-[70ch] font-ui text-body-sm text-fg-2">{sec.line}</p>
                </div>
                {sec.id === "turn" && <JourneyPlayer />}
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list.map(s => <Specimen key={s.name} s={s} />)}
                </div>
              </section>
            );
          })}
        </main>
      </LocaleOverride>
    </AdminFrame>
  );
}

// ── One widget, with who sees it and when ──
function Specimen({ s }: { s: Spec }) {
  const [run, setRun] = useState(0);
  return (
    <article className={cn("flex flex-col overflow-hidden rounded-card border-hair border-line bg-surface", s.wide && "md:col-span-2")}>
      <div className="flex items-start gap-3 border-b-hair border-line px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="font-ui text-body font-bold text-fg">{s.name}</h3>
          <p className="font-ui text-caption text-fg-2">{s.when}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-ui text-caption text-fg-3">
            {s.roles.map(r => <span key={r} className="rounded-pill bg-sunken px-2 py-0.5 font-semibold text-fg-2">{ROLE_LABEL[r]}</span>)}
            <span>{s.where}</span>
          </p>
        </div>
        <button type="button" onClick={() => setRun(n => n + 1)} aria-label={`Play ${s.name} again`} title="Play again"
          className="am-press grid h-8 w-8 shrink-0 place-items-center rounded-chip text-fg-3 hover:bg-sunken hover:text-fg">
          <RotateCcw size={15} aria-hidden />
        </button>
      </div>
      {/* Clicks inside a sample go nowhere: the library is for looking. */}
      <div key={run} className="flex flex-1 flex-col justify-center bg-page p-4 sm:p-5"
        onClickCapture={e => { if ((e.target as HTMLElement).closest("a,button")) e.preventDefault(); }}>
        {s.render()}
      </div>
    </article>
  );
}

// ── The artist's card walking through the journey, to see the motion ──
function JourneyPlayer() {
  const order = ["first", "finish", "open", "site", "near", "asked", "sign", "done"];
  const steps = order.map(k => ARTIST_STATES.find(a => a.key === k)!);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setI(n => (n + 1) % steps.length), 2600);
    return () => clearInterval(id);
  }, [playing, steps.length]);
  return (
    <div className="flex flex-col gap-4 rounded-card border-outline border-ink bg-mango-soft/50 p-4 sm:flex-row sm:items-center sm:p-6">
      <div className="flex flex-col gap-3 sm:w-[300px] sm:shrink-0">
        <p className="font-ui text-caption font-bold uppercase tracking-wide text-fg-3">An artist's journey</p>
        <p className="font-ui text-body-sm text-fg-2">Watch the card hand over to the next step as each one gets done.</p>
        <ol className="flex flex-col gap-1">
          {steps.map((s, n) => (
            <li key={s.key}>
              <button type="button" onClick={() => { setPlaying(false); setI(n); }}
                className={cn("w-full rounded-chip px-2 py-1 text-left font-ui text-label", n === i ? "bg-surface font-semibold text-fg shadow-hard-1" : "text-fg-2 hover:bg-surface/60")}>
                {n + 1}. {s.name}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => setPlaying(p => !p)}
          className="am-press inline-flex h-11 items-center justify-center rounded-control border-outline border-ink bg-mango px-4 font-ui text-control font-bold text-on-mango shadow-hard-1">
          {playing ? "Pause" : "Play the journey"}
        </button>
      </div>
      <div className="min-w-0 flex-1" onClickCapture={e => { if ((e.target as HTMLElement).closest("a,button")) e.preventDefault(); }}>
        <div className="mx-auto max-w-[560px]"><ArtistNextStep s={steps[i].s} reload={() => {}} /></div>
      </div>
    </div>
  );
}

// ── The catalogue ──
function useSpecs(): Spec[] {
  const { t, tn, locale } = useT();
  return useMemo(() => {
    const out: Spec[] = [];
    const add = (s: Spec) => out.push(s);
    const mangoIcon = (I: typeof MapPin) => <RowIcon tone="mango"><I size={18} aria-hidden /></RowIcon>;

    // Your turn: artist
    ARTIST_STATES.forEach(a => add({ section: "turn", name: a.name, roles: ["artist"], when: a.when, where: "Home",
      render: () => <ArtistNextStep s={a.s} reload={() => {}} /> }));
    // Your turn: venue
    VENUE_DEALS.forEach(v => add({ section: "turn", name: v.name, roles: ["venue"], when: v.more ? `${v.when} With ${v.more} more waiting.` : v.when, where: "Home",
      render: () => <VenueNextDeal d={v.d} more={v.more} /> }));
    VENUE_SETUP.forEach(v => add({ section: "turn", name: v.name, roles: ["venue"], when: "A new venue that isn't set up yet. One step at a time, with progress.", where: "Home",
      render: () => <SetupNext done={v.done} onStep={() => {}} /> }));
    add({ section: "turn", name: "Browse works", roles: ["venue"], when: "The venue is set up and nothing is waiting on them.", where: "Home",
      render: () => <NextStepCard eyebrow={t("next.next")} icon={<Images size={22} aria-hidden />} title={tn("ve.card_near", 12, { city: "Prague" })}
        line={t("ve.card_browse_line")} primary={{ label: t("ve.card_browse_cta"), href: "/dashboard/artists" }} /> });
    // Your turn: curator
    CURATOR_STATES.forEach(c => add({ section: "turn", name: c.name, roles: ["curator"], when: c.when, where: "Home",
      render: () => <CuratorNextStep live={c.live} /> }));

    // Deal reminders
    add({ section: "deals", name: "Deals where it's your turn", roles: ["artist", "venue", "curator"], wide: true,
      when: "Any deal waiting on this person: an agreement to sign, an offer to answer, an agreement to send.", where: "Inbox, top",
      render: () => <div className="mx-auto w-full max-w-[640px]"><DealPins pins={PINS} /></div> });

    // Work details
    const w = { onShow: null, sold: false, finishHref: "#" };
    add({ section: "work", name: "Almost ready: what's missing", roles: ["artist"], when: "A work without a photo, size or price.", where: "A work's page",
      render: () => <WorkStatusLine {...w} missing={["its size", "a price"]} /> });
    add({ section: "work", name: "Ready to place", roles: ["artist"], when: "The work has everything places need.", where: "A work's page",
      render: () => <WorkStatusLine {...w} missing={[]} /> });
    add({ section: "work", name: "On show", roles: ["artist"], when: "The work hangs at a place under a signed agreement.", where: "A work's page",
      render: () => <WorkStatusLine {...w} onShow={{ venue: "Kavárna Mlýnek", until: SOON, contract: "c" }} missing={[]} /> });
    add({ section: "work", name: "Sold", roles: ["artist"], when: "The work is sold.", where: "A work's page",
      render: () => <WorkStatusLine {...w} sold missing={[]} /> });

    // Works groups
    const shell = (k: keyof typeof SHELL, face: React.ReactNode, pad = "p-4") => <div className={`relative rounded-card ${SHELL[k]} ${pad}`}>{k === "reserved" && <Notches />}{face}</div>;
    const CK: Checks = { photo: "1 · add more", size: null, price: "9 500 Kč", title: "Field in July", medium: "Oil", year: null, story: null };
    const CK2: Checks = { photo: null, size: "50 × 70 cm", price: null, title: "Garden after rain", medium: null, year: "2026", story: null };
    add({ section: "groups", name: "Needs one detail, folded", roles: ["artist"], when: "Works missing a photo, size or price. Counts what is missing, however many works.", where: "Works",
      render: () => shell("needs", <NeedsFace n={10} miss={{ price: 6, size: 3, photo: 1 }} pics={[IMG.field, IMG.garden, IMG.zizkov]} />) });
    add({ section: "groups", name: "Mini checklist (one work)", roles: ["artist"], when: "Opened Needs group with 1-2 works, or a tapped dot row. Every line opens that row of the edit page.", where: "Works, Needs opened",
      render: () => <div className="mx-auto w-full max-w-[400px]"><ChecklistCard id="x" title="Field in July" img={IMG.field} checks={CK} /></div> });
    add({ section: "groups", name: "Dot rows (many works)", roles: ["artist"], when: "Opened Needs group with 3 or more works: seven dots per work, same order.", where: "Works, Needs opened",
      render: () => <div className="mx-auto flex w-full max-w-[400px] flex-col gap-2 rounded-card bg-mango-soft p-3"><DotKey /><DotRow title="Field in July" img={IMG.field} checks={CK} /><DotRow title="Garden after rain" img={IMG.garden} checks={CK2} /></div> });
    add({ section: "groups", name: "Reserved ticket", roles: ["artist"], when: "A buyer holds a work for 48 hours (Getting paid). The ring counts down; a tick once they say they paid.", where: "Works",
      render: () => <div className="flex flex-col gap-4">{shell("reserved", <ReservedFace holds={[{ id: "h", title: "Morning on Žižkov", img: IMG.zizkov, price: "12 500 Kč", hours: 31, claimed: false }]} />)}{shell("reserved", <ReservedFace holds={[{ id: "h", title: "Field in July", img: IMG.field, price: "9 500 Kč", hours: 12, claimed: true }]} />)}</div> });
    add({ section: "groups", name: "Ready to place: shelf", roles: ["artist"], when: "Works with photo, size and price. Total on offer in Kč.", where: "Works",
      render: () => shell("available", <ShelfFace n={3} total="38 000 Kč" min="6 800 Kč" max="18 000 Kč" pics={[{ src: IMG.field, w: 40, h: 50 }, { src: IMG.garden, w: 70, h: 50 }, { src: IMG.zizkov, w: 30, h: 40 }]} />) });
    add({ section: "groups", name: "On a wall + Sold", roles: ["artist"], when: "Side by side while both are folded. Wall: place and scans this week. Sold: this year in Kč, a bar per month.", where: "Works",
      render: () => <div className="grid grid-cols-2 gap-3">{shell("wall", <WallFace n={3} place="Kavárna Mlýnek" places={1} scans={18} pics={[IMG.field, IMG.garden, IMG.zizkov]} />, "p-3.5")}{shell("sold", <SoldFace n={5} sum="86 000 Kč" months={[0, 0, 9800, 0, 0, 24000, 0, 0, 40000, 0, 12200, 0]} last="Last: Field in July · 3. 11." />, "p-3.5")}</div> });
    add({ section: "groups", name: "In the studio + Archived", roles: ["artist"], when: "Ideas and works in progress; archived works as one quiet line.", where: "Works",
      render: () => <div className="flex flex-col gap-3">{shell("studio", <StudioFace ideas={1} working={2} pics={[IMG.garden, IMG.zizkov]} />)}{shell("archived", <ArchivedFace n={2} pics={[IMG.field, IMG.garden]} />, "px-4 py-3.5")}</div> });
    const T = ({ src, children, label }: { src: string; children?: React.ReactNode; label: React.ReactNode }) => (
      <div className="flex flex-col gap-1"><span className="relative block"><span className="block aspect-[4/5] overflow-hidden rounded-control border-hair border-line">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src} alt="" className="h-full w-full object-cover" /></span>{children}</span>{label}</div>
    );
    add({ section: "groups", name: "Mini widgets per work (opened groups)", roles: ["artist"], when: "Price tag (ready), scans (on a wall), clock (reserved), SOLD stamp + certificate (sold), stage (studio).", where: "Works, group opened",
      render: () => (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          <T src={IMG.field} label={<span className="font-ui text-label font-semibold">Field in July</span>}><PriceTag price="9 500 Kč" /></T>
          <T src={IMG.garden} label={<span className="font-ui text-label font-semibold">Garden</span>}><ScanBadge n={7} /></T>
          <T src={IMG.zizkov} label={<span className="font-ui text-label font-semibold">Žižkov</span>}><HoldRing hours={31} size={52} className="absolute right-1.5 top-1.5" /></T>
          <T src={IMG.field} label={<><span className="font-ui text-label font-semibold">Field</span><CertChip number="ART-2026-0014-K7QM" /></>}><SoldStamp /></T>
          <T src={IMG.garden} label={<><span className="font-ui text-label font-semibold">Garden</span><StageChip idea={false} /></>} />
        </div>
      ) });

    // Home rows
    const places = NEAR.map(n => ({ name: n.poster?.full_name || "" }));
    add({ section: "rows", name: "Artist Home widgets", roles: ["artist"], when: "Under the Your turn card: places near you, the next date, and this week's scans.", where: "Home",
      render: () => (
        <div className="flex flex-col gap-3">
          <PlacesWidget count={NEAR.length} places={places} city="Prague" href="#" />
          <div className="grid grid-cols-2 gap-3">
            <CalendarWidget next={{ title: "Hanging at Kavárna Mlýnek", start_date: SOON, start_time: "17:00", all_day: false }} href="#" />
            <WeekWidget hasLabels scans={14} taps={3} days={[1, 0, 3, 2, 0, 5, 3]} top="Kavárna Mlýnek" href="#" />
          </div>
        </div>
      ) });
    add({ section: "rows", name: "Artist Home widgets, nothing yet", roles: ["artist"], when: "A new artist: each widget shows its empty shape and points to a first step.", where: "Home",
      render: () => (
        <div className="flex flex-col gap-3">
          <PlacesWidget count={0} places={[]} city="Prague" href="#" />
          <div className="grid grid-cols-2 gap-3">
            <CalendarWidget next={null} href="#" />
            <WeekWidget hasLabels={false} scans={0} taps={0} href="#" />
          </div>
        </div>
      ) });
    add({ section: "rows", name: "Artist Home widgets, quiet week", roles: ["artist"], when: "Labels are out but nobody scanned yet. Something happens today.", where: "Home",
      render: () => (
        <div className="grid grid-cols-2 gap-3">
          <CalendarWidget next={{ title: "Open call deadline: Paper and Light", start_date: TODAY, start_time: null, all_day: true }} href="#" />
          <WeekWidget hasLabels scans={0} taps={0} days={[0, 0, 0, 0, 0, 0, 0]} href="#" />
        </div>
      ) });
    add({ section: "rows", name: "Venue Home rows", roles: ["venue"], when: "Works the venue could hang, and its open call.", where: "Home",
      render: () => (
        <ListSection>
          <Row lead={mangoIcon(Images)} title={tn("ve.row_works", 24)} sub={tn("ve.row_works_near", 9, { city: "Prague" })} href="#" />
          <Row lead={mangoIcon(Store)} title="Two walls for spring" sub={tn("ve.row_call_offers", 3)} href="#" />
        </ListSection>
      ) });

    // Cards in lists
    add({ section: "cards", name: "Post in Places", roles: ["artist", "venue", "curator"], when: "An open call, show or wall space in the Places feed.", where: "Places",
      render: () => <div className="mx-auto w-full max-w-[360px]"><SceneCard item={OPEN_CALL} mine={false} onOpen={() => {}} /></div> });
    add({ section: "cards", name: "Open wall (Open for you)", roles: ["artist"], when: "A place on Artomango looking for art now, or a place you asked or kept that opened its wall.", where: "Places › Open for you",
      render: () => <div className="mx-auto w-full max-w-[340px]"><OpenCard href="#" name="Kavárna Mlýnek" facts="Praha 7 · until 31. 1." sole pic={<WallArt seed="mlynek" />} /></div> });
    add({ section: "cards", name: "Kept places", roles: ["artist"], when: "Places an artist kept for later in Places to ask (no fitting work yet).", where: "Places › Open for you",
      render: () => <div className="mx-auto w-full max-w-[360px]"><KeptPlaces places={[{ id: "k1", name: "Místo", photos: [] }, { id: "k2", name: "EMA espresso bar", photos: [] }, { id: "k3", name: "Vnitroblock", photos: [] }]} /></div> });
    add({ section: "cards", name: "Project with offers", roles: ["curator"], when: "A curator's project that artists offered works to.", where: "Projects",
      render: () => <ProjectCard p={PROJECTS.offers} /> });
    add({ section: "cards", name: "Project, nobody yet", roles: ["curator"], when: "A new project with no artists in it.", where: "Projects",
      render: () => <ProjectCard p={PROJECTS.draft} /> });

    // Notes after a move
    const toast = (name: string, roles: Role[], when: string, where: string, tt: Parameters<typeof ToastCard>[0]["t"]) =>
      add({ section: "toasts", name, roles, when, where, render: () => <ToastCard t={tt} onClose={() => {}} className="mx-auto" /> });
    toast("Opened to a wall", ["artist"], "After one tap on Open to a wall.", "Home", { title: t("next.opened"), body: t("next.opened_body"), action: { label: t("next.who"), href: "#" } });
    toast("Offer sent", ["artist", "venue", "curator"], "After an offer or request, when it isn't the first.", "Offer sheet", { title: "Sent to Kavárna Mlýnek", body: "They get an email now. We'll tell you the moment they answer." });
    toast("Signed, waiting for them", ["artist", "venue", "curator"], "After signing, while the other side hasn't.", "Agreement", { title: "Signed", body: "Waiting for Kavárna Mlýnek to sign. We'll tell you the moment it's done." });
    toast("Chat archived, with Undo", ["artist", "venue", "curator"], "After swiping a chat away. Undo works until the line runs out.", "Inbox", { title: t("inbox.archived_one", { name: "Kavárna Mlýnek" }), body: t("inbox.archived_body"), undo: () => {}, ms: 6000 });
    toast("Passed on an offer, with Undo", ["artist", "venue", "curator"], "Instead of an Are you sure box.", "Deals", { title: "You passed", body: "We'll let Lena know kindly. You can still message each other.", tone: "plain", undo: () => {}, ms: 6000 });
    toast("Something failed", ["artist", "venue", "curator"], "When a save doesn't go through.", "Anywhere", { title: t("common.try_again"), tone: "plain" });

    // Celebrations
    const moment = (name: string, roles: Role[], when: string, where: string, m: Parameters<typeof MomentCard>[0]["moment"]) =>
      add({ section: "moments", name, roles, when, where, render: () => <div className="flex justify-center"><MomentCard moment={m} onClose={() => {}} /></div> });
    moment("First offer", ["artist"], "The artist's first offer to a place.", "Offer sheet",
      { title: "Your first offer is out", body: "Kavárna Mlýnek gets an email now with your work. If they're interested, they send an agreement and you both sign. We'll tell you the moment they answer.", image: IMG.field, primary: { label: "See it in Deals", href: "#" } });
    moment("First request", ["venue", "curator"], "A venue's or curator's first request to an artist.", "Request sheet",
      { title: "Your first request is out", body: "Lena gets an email now. If they say yes, you send a simple agreement, already filled in.", image: IMG.garden, primary: { label: "See it in Deals", href: "#" } });
    moment("First deal signed", ["artist", "venue", "curator"], "Both sides signed for the first time.", "Agreement",
      { title: "It's a deal", body: "You've both signed. Next, print a label for each work: its QR code opens the piece's page, and you'll see every scan. The dates are in your Planner.", image: IMG.zizkov, primary: { label: "Print the wall labels", href: "#" }, secondary: { label: "See your Planner", href: "#" } });
    moment("Site is live (artist)", ["artist"], "The artist saved their site for the first time.", "Site",
      { title: "Your site is live", body: "Your works are on your own page. Put the link in your bio, an email or a message.", primary: { label: "Open your site", href: "#" } });
    moment("Site is live (venue)", ["venue"], "The venue saved their site for the first time.", "Site",
      { title: "Your site is live", body: "Artists can see your place, your walls and what you're looking for. Share the link anywhere.", primary: { label: "Open your site", href: "#" } });
    moment("Walls posted", ["venue"], "The venue's first wall post.", "Post sheet",
      { title: "Your walls are posted", body: "Artists in Prague with works open to a wall see it now. We'll tell you the moment one does.", primary: { label: "Browse works now", href: "#" } });

    // Page hints
    const hint = (name: string, roles: Role[], where: string, title: string, body: string) =>
      add({ section: "hints", name, roles, when: "The first time someone opens the page.", where, render: () => <HintCard title={title} onClose={() => {}}>{body}</HintCard> });
    hint("Studio", ["artist"], "Studio", "Your studio.", "Every work you add lives here, private or public. Turn on Open to a wall on a work and places looking for art can ask for it.");
    hint("Deals", ["artist", "venue", "curator"], "Deals", "Every deal in one place.", "Each card shows the works, where it stands, and the one thing to do next. Your turn is marked in yellow.");
    hint("Planner", ["artist", "venue", "curator"], "Planner", "Your planner fills itself.", "When you sign an agreement, the hanging and taking-down dates land here on their own. Add your own to-dos and events anytime.");

    // Empty pages
    const empty = (name: string, roles: Role[], where: string, node: ReactNode) =>
      add({ section: "empty", name, roles, when: "Nothing here yet.", where, render: () => node });
    const go = (label: string, variant: "primary" | "secondary" = "primary") => <ButtonLink href="#" variant={variant} className="am-press">{label}</ButtonLink>;
    const plus = (label: string) => <ButtonLink href="#" variant="primary" className="am-press"><Plus size={16} aria-hidden /> {label}</ButtonLink>;
    empty("Works", ["artist"], "Works", <NeverEmpty
      example={<div className="grid grid-cols-3 gap-2">{["#1F3A5F", "#E9DFC4", "#C65A2E"].map(c => <div key={c} className="aspect-[4/5] rounded-control" style={{ background: c }} />)}</div>}
      title={t("works.empty_title")} body={t("works.empty_body")} action={plus(t("next.first_cta"))} />);
    empty("Places, quiet city", ["artist"], "Places", <NeverEmpty exampleLabel={t("places.early")}
      example={<div className="aspect-[16/7] overflow-hidden rounded-control"><WallArt seed="q" /></div>}
      title={t("places.quiet_title", { city: "Prague" })} body={t("places.quiet_body")} action={go(t("places.quiet_works"))} />);
    empty("Inbox", ["artist", "venue", "curator"], "Inbox", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex items-start gap-3 pr-16"><Avatar name="Kavárna Mlýnek" /><span className="flex flex-col gap-0.5"><span className="font-ui text-label font-semibold text-fg">Kavárna Mlýnek</span><span className="font-ui text-caption text-fg-3">…</span></span></div>}
      title={t("inbox.empty_title")} body={t("inbox.empty_body")} action={go(t("inbox.empty_cta"))} />);
    empty("Inbox, no search match", ["artist", "venue", "curator"], "Inbox", <NeverEmpty title={t("inbox.none_q", { q: "mlýnek" })} body={t("inbox.none_q_body")}
      widen={<Chip>{t("inbox.clear_search")}</Chip>} />);
    empty("Calendar", ["artist", "venue", "curator"], "Calendar", <NeverEmpty title={t("cal.empty_title")} body={t("cal.empty_body")}
      action={plus(t("cal.add"))} secondary={go(t("cal.find_calls"), "secondary")} />);
    empty("Sales", ["artist"], "Sales", <NeverEmpty title={t("sales.empty_title")} body={t("sales.empty_body")} action={plus(t("sales.record"))} />);
    empty("Agreements", ["artist", "venue", "curator"], "Agreements", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex items-center gap-3"><Check size={18} aria-hidden className="text-fg-3" /><div className="flex flex-col"><span className="font-ui text-body font-semibold text-fg">Kavárna Mlýnek · Evening Water</span></div></div>}
      title={t("agr.empty")} body={t("agr.empty_line")} action={go(t("agr.see_deals"))} secondary={go(t("agr.new"), "secondary")} />);
    empty("Collectors", ["artist"], "Collectors", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex items-center gap-3"><Avatar name="Petr K." size="md" /><div className="flex flex-col"><span className="font-ui text-body font-semibold text-fg">Petr K.</span></div></div>}
      title={t("col.empty")} body={t("col.empty_line")} action={plus(t("col.add"))} />);
    empty("Wall labels", ["artist", "venue"], "Labels", <NeverEmpty title={t("labels.empty_title")} body={t("labels.empty_body")}
      example={<div className="flex items-center gap-3 rounded-control bg-surface p-3"><span className="grid h-14 w-14 place-items-center rounded-chip border-outline border-ink font-ui text-caption font-bold">QR</span><span className="font-ui text-label font-semibold text-fg">Field in July</span></div>}
      action={plus(t("labels.make"))} />);
    empty("Walls, no open call", ["venue"], "Walls", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex flex-col gap-1 pr-16"><span className="font-display text-h3 text-fg">{t("walls.example_title")}</span><span className="font-ui text-body-sm text-fg-3">{t("walls.example_terms")}</span></div>}
      title={t("walls.no_call")} body={t("walls.no_call_body")} action={plus(t("walls.post"))} />);
    empty("On your walls", ["venue"], "Home", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex items-center gap-3 pr-16"><span className="h-16 w-14 rounded-control bg-mango-soft" /><span className="flex flex-col"><span className="font-ui text-label font-semibold text-fg">{t("add.title_ph")}</span><span className="font-ui text-caption text-fg-3">Lena N. · {t("ve.until", { date: shortDay(SOON, locale) })}</span></span></div>}
      title={t("ve.walls_free")} body={t("ve.walls_free_body")} />);
    empty("Artists, no match", ["venue", "curator"], "Artists", <NeverEmpty title={t("art.no_match")} body={t("art.no_match_body")} widen={<Chip>{t("art.clear_filters")}</Chip>} />);
    empty("Projects", ["curator"], "Projects", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex flex-col gap-1 pr-16"><span className="font-display text-h3 text-fg">Paper and Light</span><span className="font-ui text-body-sm text-fg-3">{t("cu.example_line")}</span></div>}
      title={t("cu.first")} body={t("cu.first_line")} action={plus(t("cu.first_cta"))} />);
    empty("Updates", ["artist", "venue", "curator"], "You › Updates", <NeverEmpty title={t("updates.empty_title")} body={t("updates.empty_body")} action={go(t("updates.open_inbox"))} />);
    empty("Invites", ["artist", "venue", "curator"], "You › Invite", <NeverEmpty exampleLabel={t("common.example")}
      example={<div className="flex flex-col"><span className="font-ui text-body font-semibold text-fg">Tomáš R.</span><span className="font-ui text-body-sm text-fg-3">{t("me.i.joined_on", { date: shortDay(SOON, locale) })}</span></div>}
      title={t("me.i.none")} body={t("me.i.none_line")} />);
    empty("My art (visitor)", ["visitor"], "/my", <NeverEmpty title={t("my.empty")} body={t("my.empty_line")} action={go(t("my.explore"))} />);
    empty("Deal is gone", ["artist", "venue", "curator"], "A deal's page", <NeverEmpty title={t("deal.gone")} body={t("deal.gone_body")} action={go(t("inbox.deals"), "secondary")} />);

    return out;
  }, [t, tn, locale]);
}
