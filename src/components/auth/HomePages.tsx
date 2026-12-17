"use client";
// The home page (artomango.com) is the front door and nothing else: one
// screen on a computer, three swipeable screens on a phone (promise, what you
// get, sign up). No scrolling, no feed, no marketing sections. The sign-up
// itself is the same flow as /start, so a visitor never leaves the page.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Brush, Coffee, Images, QrCode } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Painting } from "@/components/brand/Painting";
import { LangSwitch } from "@/components/public/BuyBar";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

type Role = { key: "artist" | "place" | "curator" | "scanner"; Icon: typeof Brush; x: number; y: number; toWork: boolean };
// Where each role sits (in % of the box), and which way things move along its line.
const ROLES: Role[] = [
  { key: "artist", Icon: Brush, x: 17, y: 26, toWork: true },     // makes it, offers it
  { key: "place", Icon: Coffee, x: 83, y: 26, toWork: false },    // gets it on a wall
  { key: "curator", Icon: Images, x: 17, y: 74, toWork: true },    // picks it for a show
  { key: "scanner", Icon: QrCode, x: 83, y: 74, toWork: false },  // scans, buys from the artist
];

/** The ecosystem in one picture: the work in the middle, everyone around it,
 *  thin ink lines with a mango dot travelling along each. Quiet: ink on paper. */
function Ecosystem() {
  const { t } = useT();
  const W = 500, H = 400, cx = W / 2, cy = H / 2;
  return (
    <figure aria-label={t("home.eco_title")} className="py-5"><div className="relative aspect-[5/4] w-full">
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full overflow-visible">
        {ROLES.map((r, i) => {
          const x = (r.x / 100) * W, y = (r.y / 100) * H;
          const d = r.toWork ? `M${x} ${y} L${cx} ${cy}` : `M${cx} ${cy} L${x} ${y}`;
          return (
            <g key={r.key}>
              <path d={d} fill="none" stroke="var(--color-ink, #111110)" strokeOpacity=".35" strokeWidth="1.4" strokeDasharray="2 6" strokeLinecap="round" className="am-flow" />
              <circle r="4.5" opacity="0" fill="#E9C54E" stroke="#111110" strokeWidth="1" className="motion-reduce:hidden">
                <animateMotion dur="3.6s" begin={`${i * 0.9}s`} repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
                <animate attributeName="opacity" dur="3.6s" begin={`${i * 0.9}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.15;.8;1" />
              </circle>
            </g>
          );
        })}
      </svg>

      {/* The work: the one thing everyone is here for */}
      <div className="absolute left-1/2 top-1/2 w-[30%] -translate-x-1/2 -translate-y-1/2 am-ink-in">
        <div className="relative grid aspect-square place-items-center overflow-hidden rounded-card border-outline border-ink bg-surface shadow-hard-1">
          <Painting name="mango" sizes="140px" className="h-[78%] w-auto" />
        </div>
        <p className="pt-2 text-center font-ui text-caption font-semibold text-fg">{t("home.eco_work")}</p>
      </div>

      {ROLES.map((r, i) => {
        const top = r.y < 50;
        return (
          <div key={r.key} className="am-ink-in absolute flex w-[40%] flex-col items-center text-center"
            style={{ left: `${r.x}%`, top: `${r.y}%`, transform: `translate(-50%, ${top ? "calc(-100% + 22px)" : "-22px"})`, animationDelay: `${120 + i * 90}ms` }}>
            {!top && <Node Icon={r.Icon} />}
            <span className={cn("block font-ui text-label font-semibold leading-tight text-fg", top ? "" : "pt-2")}>{t(`home.r_${r.key}`)}</span>
            <span className={cn("block font-ui text-caption leading-snug text-fg-2", top && "pb-2")}>{t(`home.r_${r.key}_b`)}</span>
            {top && <Node Icon={r.Icon} />}
          </div>
        );
      })}
    </div></figure>
  );
}

function Node({ Icon }: { Icon: typeof Brush }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-pill border-outline border-ink bg-page">
      <Icon size={18} strokeWidth={1.75} aria-hidden className="text-fg" />
    </span>
  );
}

// The desktop left half is drawn once on a fixed 720 x 900 artboard and scaled
// as a whole to fit the panel, like a painting in a frame: browser zoom or an
// odd window size changes its size, never its composition.
const BOARD_W = 720, BOARD_H = 900;

/** Desktop left half: the promise, the ecosystem and the sparrow, one composition. */
export function HomeAside() {
  const { t } = useT();
  const ref = useRef<HTMLElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setK(Math.min(el.clientWidth / BOARD_W, el.clientHeight / BOARD_H));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const board = { width: BOARD_W, height: BOARD_H, transform: `scale(${k})` };
  return (
    <aside ref={ref} className="relative hidden h-screen overflow-hidden border-r-hair border-line bg-sunken lg:sticky lg:top-0 lg:block">
      {/* Words and diagram hang from the top left */}
      <div className="absolute left-0 top-0 origin-top-left" style={board}>
        <div className="am-tab-in px-14 pt-16">
          {/* The name as words, and one plain sentence of what this is: people
              (and Google's app review) must see both without signing in. */}
          <h1 className="pb-3 font-ui text-[14px] font-semibold uppercase tracking-[0.14em] text-fg-2">Artomango</h1>
          <h2 className="max-w-[560px] font-display text-[64px] font-extrabold leading-[0.92] tracking-[-0.01em] text-fg">{t("st.hero")}</h2>
          <p className="max-w-[500px] pt-4 font-ui text-[16px] leading-[1.5] text-fg-2">{t("home.what")}</p>
          <Link href="/about" className="mt-2 inline-flex items-center gap-1 font-ui text-[15px] font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ink">{t("home.about")} <ArrowRight size={15} aria-hidden /></Link>
          <div className="w-[540px] -ml-3 pt-2"><Ecosystem /></div>
        </div>
      </div>
      {/* The sparrow rests at the bottom right of the same board as the words,
          so at any window size it keeps clear of the diagram's captions
          (Dec 2026 testers: it covered "Scanners" at 1366 × 860). */}
      <div className="pointer-events-none absolute left-0 top-0 origin-top-left" style={board} aria-hidden>
        <Painting name="sparrow" eager sizes="40vw" className="absolute -bottom-12 -right-10 h-auto w-[300px]" />
      </div>
    </aside>
  );
}

/** Small print under the sign-up, like a quiet colophon. */
export function HomeFooter({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <footer className={cn("mx-auto w-full max-w-[460px] flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-6 font-ui text-caption text-fg-3", className)}>
      <Link href="/about" className="hover:text-fg">{t("home.about_short")}</Link>
      <Link href="/explore" className="hover:text-fg">{t("home.explore")}</Link>
      <Link href="/privacy" className="hover:text-fg">{t("settings.privacy")}</Link>
      <Link href="/terms" className="hover:text-fg">{t("settings.terms")}</Link>
      <span>© {new Date().getFullYear()} Artomango · Praha</span>
    </footer>
  );
}

/** Phone: three full screens side by side. Swipe, tap a dot, or the buttons. */
export function HomePager({ signup }: { signup: ReactNode }) {
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0); // scroll position in pages, fractional while swiping
  const page = Math.round(p);

  useEffect(() => {
    // Coming back from the email step: land on the sign-up page again.
    if (sessionStorage.getItem("am_home_page") === "2" && ref.current) {
      ref.current.scrollLeft = ref.current.clientWidth * 2;
    }
  }, []);
  useEffect(() => { sessionStorage.setItem("am_home_page", String(page)); }, [page]);

  const go = (i: number) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: "smooth" });
  // The paintings drift a little slower than the page: a sense of depth.
  const drift = (i: number) => ({ transform: `translateX(${(i - p) * -48}px)` });
  const labels = [t("home.page1"), t("home.eco_title"), t("st.start_title")];

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-page lg:hidden">
      <header className="flex h-16 shrink-0 items-center justify-between px-5">
        <Wordmark />
        <LangSwitch />
      </header>

      <div ref={ref} onScroll={e => setP(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

        {/* 1 · The promise */}
        <section aria-label={labels[0]} className="relative flex w-full shrink-0 snap-start flex-col overflow-hidden px-5 pb-6">
          <div aria-hidden className="relative min-h-0 flex-1" style={drift(0)}>
            <Painting name="sparrow" eager sizes="90vw" className="absolute -right-6 top-0 h-full max-h-[330px] w-auto max-w-[105%] object-contain object-right-top" />
          </div>
          <h1 className="pb-2 font-ui text-caption font-semibold uppercase tracking-[0.14em] text-fg-2">Artomango</h1>
          <h2 className="font-display text-[44px] font-extrabold leading-[0.92] tracking-[-0.01em] text-fg">{t("st.hero")}</h2>
          <p className="pt-3 font-ui text-body text-fg-2">{t("home.what")}</p>
          <div className="flex flex-col gap-3 pt-6">
            {/* Page 1 only leads on to the picture; signing up is page 2's job */}
            <button type="button" onClick={() => go(1)} className="am-press flex h-14 items-center justify-center gap-2 rounded-pill border-outline border-ink bg-surface font-ui text-label font-bold text-fg">
              {t("home.see_how")} <ArrowRight size={18} aria-hidden />
            </button>
            <Link href="/login" className="am-press flex h-12 items-center justify-center font-ui text-label font-semibold text-fg-2 underline underline-offset-4">{t("home.have_account")}</Link>
          </div>
          <p className="flex justify-center gap-4 pt-1 font-ui text-caption text-fg-3">
            <Link href="/about" className="hover:text-fg">{t("home.about_short")}</Link>
            <Link href="/privacy" className="hover:text-fg">{t("settings.privacy")}</Link>
            <Link href="/terms" className="hover:text-fg">{t("settings.terms")}</Link>
          </p>
        </section>

        {/* 2 · What you get */}
        <section aria-label={labels[1]} className="relative flex w-full shrink-0 snap-start flex-col overflow-hidden px-5 pb-6">
          <div aria-hidden className="relative h-36 shrink-0 [@media(max-height:760px)]:hidden" style={drift(1)}>
            <Painting name="blossom" sizes="80vw" className="absolute -right-8 -top-2 h-auto w-[86%] max-w-[380px]" />
          </div>
          <h2 className="font-display text-[36px] [@media(max-height:760px)]:pt-4 font-extrabold leading-[0.95] text-fg">{t("home.eco_title")}</h2>
          <div className="mx-auto w-full max-w-[360px] pt-5 [@media(max-height:700px)]:max-w-[300px] [@media(max-height:700px)]:pt-2"><Ecosystem /></div>
          <p className="pt-2 [@media(max-height:700px)]:hidden font-ui text-body-sm text-fg-3">{t("home.free")}</p>
          <div className="mt-auto pt-4">
            <button type="button" onClick={() => go(2)} className="am-press flex h-14 w-full items-center justify-center gap-2 rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1">
              {t("home.get_started")} <ArrowRight size={18} aria-hidden />
            </button>
          </div>
        </section>

        {/* 3 · Sign up, right here */}
        <section aria-label={labels[2]} className="relative flex w-full shrink-0 snap-start flex-col gap-5 overflow-y-auto overflow-x-hidden px-5 pb-6">
          <div aria-hidden className="relative -mb-2 h-24 shrink-0" style={drift(2)}>
            <Painting name="mango" sizes="120px" className="absolute right-0 top-0 h-24 w-auto" />
          </div>
          {signup}
        </section>
      </div>

      <nav aria-label={t("home.pages")} className="flex h-12 shrink-0 items-center justify-center gap-1 pb-[env(safe-area-inset-bottom)]">
        {labels.map((l, i) => (
          <button key={i} type="button" onClick={() => go(i)} aria-label={l} aria-current={page === i ? "step" : undefined}
            className="grid h-11 w-11 place-items-center">
            <span className={cn("block h-2 rounded-pill transition-all duration-300", page === i ? "w-6 bg-ink" : "w-2 bg-line-strong")} />
          </button>
        ))}
      </nav>
    </div>
  );
}
