"use client";
// The home page (artomango.com) is the front door and nothing else: one
// screen on a computer, three swipeable screens on a phone (promise, what you
// get, sign up). No scrolling, no feed, no marketing sections. The sign-up
// itself is the same flow as /start, so a visitor never leaves the page.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Brush, Coffee, Images, QrCode } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Painting } from "@/components/brand/Painting";
import { LangSwitch } from "@/components/public/BuyBar";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

type Role = { key: "artist" | "place" | "curator" | "scanner"; Icon: typeof Brush; x: number; y: number; toWork: boolean; bend: number; twig: "leaf" | "blossom" };
// Where each role sits (in % of the box), which way petals drift along its
// branch, how the branch bows, and what grows on it.
const ROLES: Role[] = [
  { key: "artist", Icon: Brush, x: 17, y: 26, toWork: true, bend: 34, twig: "leaf" },        // makes it, offers it
  { key: "place", Icon: Coffee, x: 83, y: 26, toWork: false, bend: -30, twig: "blossom" },   // gets it on a wall
  { key: "curator", Icon: Images, x: 17, y: 74, toWork: true, bend: -32, twig: "blossom" },  // picks it for a show
  { key: "scanner", Icon: QrCode, x: 83, y: 74, toWork: false, bend: 28, twig: "leaf" },     // scans, buys from the artist
];

type P = [number, number];
const SUMI = "#2B2A26", SAGE = "#A9B89A", ROSE = "#E3B9AE", OCHRE = "#C9A77A";

/** A brush stroke along points: thick in the middle of the stroke, thin at both ends. */
function stroke(pts: P[], w: (t: number) => number) {
  const L: P[] = [], R: P[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    const h = w(i / (pts.length - 1)) / 2, nx = -dy / n * h, ny = dx / n * h;
    L.push([p[0] + nx, p[1] + ny]); R.push([p[0] - nx, p[1] - ny]);
  });
  const f = (q: P) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  return `M${L.map(f).join(" L")} L${R.reverse().map(f).join(" L")} Z`;
}
const quad = (a: P, c: P, b: P, t: number): P => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

/** The ecosystem as a small bird-and-flower painting: the work hangs in the
 *  middle, each role sits at the end of an ink branch, and petals drift along
 *  the branches. Ink on paper, mostly empty space. */
function Ecosystem() {
  const { t } = useT();
  const ink = `am-ink-${useId().replace(/:/g, "")}`;
  const W = 500, H = 400, C: P = [W / 2, H / 2];
  return (
    <figure aria-label={t("home.eco_title")} className="py-5"><div className="relative aspect-[5/4] w-full">
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          {/* Ink bleeding a little into the paper fibres */}
          <filter id={ink} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="2.2" />
          </filter>
          <filter id={`${ink}-soft`} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="1" seed="3" />
            <feDisplacementMap in="SourceGraphic" scale="0.9" />
          </filter>
        </defs>
        {ROLES.map((r, i) => {
          const A: P = [(r.x / 100) * W, (r.y / 100) * H];
          const dx = C[0] - A[0], dy = C[1] - A[1], len = Math.hypot(dx, dy);
          const ctrl: P = [(A[0] + C[0]) / 2 - dy / len * r.bend, (A[1] + C[1]) / 2 + dx / len * r.bend];
          const pts = Array.from({ length: 28 }, (_, k) => quad(A, ctrl, C, 0.17 + (k / 27) * 0.73));
          const branch = stroke(pts, u => 0.7 + 3.9 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.7);
          // A twig off the branch, a little past halfway, bending outward
          const base = quad(A, ctrl, C, 0.3), ahead = quad(A, ctrl, C, 0.34);
          const tx0 = ahead[0] - base[0], ty0 = ahead[1] - base[1];
          const side = Math.sign(tx0) * Math.sign(A[1] - C[1]) || 1; // twig points up on top branches, down on bottom ones
          const tx = ahead[0] - base[0], ty = ahead[1] - base[1], tn = Math.hypot(tx, ty);
          const tip: P = [base[0] + (-ty / tn) * 26 * side + (tx / tn) * 14, base[1] + (tx / tn) * 26 * side + (ty / tn) * 14];
          const twig = stroke([base, [(base[0] + tip[0]) / 2 + 2, (base[1] + tip[1]) / 2 - 2], tip], u => 2.6 * (1 - u) + 0.5);
          const ang = Math.atan2(tip[1] - base[1], tip[0] - base[0]) * 180 / Math.PI;
          const motion = (r.toWork ? pts : [...pts].reverse()).map((q, k) => `${k ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(" ");
          return (
            <g key={r.key}>
              <g filter={`url(#${ink})`} className="am-ink-in" style={{ animationDelay: `${i * 90}ms` }}>
                <path d={branch} fill={SUMI} fillOpacity=".78" />
                <path d={twig} fill={SUMI} fillOpacity=".7" />
              </g>
              {r.twig === "leaf" ? (
                <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${ang}) scale(1.45)`} className="am-ink-in" style={{ animationDelay: `${200 + i * 90}ms` }}>
                  <path d="M0 0 Q8 -7 19 0 Q8 6 0 0Z" fill={SAGE} fillOpacity=".85" />
                  <path d="M1 0 Q9 -1 17 0" fill="none" stroke={SUMI} strokeOpacity=".35" strokeWidth=".8" />
                  <path d="M-2 4 Q4 9 12 9 Q5 4 -2 4Z" fill={SAGE} fillOpacity=".55" />
                </g>
              ) : (
                <g transform={`translate(${tip[0]} ${tip[1]}) scale(1.35)`} className="am-ink-in" style={{ animationDelay: `${200 + i * 90}ms` }}>
                  {[0, 72, 144, 216, 288].map(d => (
                    <ellipse key={d} cx="0" cy="-4.2" rx="3.4" ry="4.2" transform={`rotate(${d + ang})`} fill={ROSE} fillOpacity=".9" />
                  ))}
                  <circle r="1.8" fill={OCHRE} />
                  <circle cx="-9" cy="7" r="2.2" fill={ROSE} fillOpacity=".75" />
                </g>
              )}
              {/* A petal drifting along the branch: things moving between people */}
              <ellipse rx="3.6" ry="2.1" opacity="0" fill={ROSE} className="motion-reduce:hidden">
                <animateMotion dur="5.2s" begin={`${i * 1.3}s`} repeatCount="indefinite" path={motion} rotate="auto" />
                <animate attributeName="opacity" dur="5.2s" begin={`${i * 1.3}s`} repeatCount="indefinite" values="0;.95;.95;0" keyTimes="0;.15;.75;1" />
              </ellipse>
            </g>
          );
        })}
      </svg>

      {/* The work, mounted like a small painting, with an Artomango seal */}
      <div className="absolute left-1/2 top-1/2 w-[30%] -translate-x-1/2 -translate-y-1/2 am-ink-in">
        <div className="relative rounded-[3px] border-hair border-line-strong bg-[#F4EEDF] p-[7%] shadow-[0_6px_18px_-10px_rgba(43,42,38,.45)]">
          <div className="grid aspect-square place-items-center bg-[#FBF8F0] ring-1 ring-[rgba(43,42,38,.12)]">
            <Painting name="mango" sizes="140px" className="h-[80%] w-auto" />
          </div>
          <span aria-hidden className="absolute bottom-[11%] right-[11%] grid h-[15%] w-[15%] place-items-center rounded-[2px] bg-[#B5523B]/85 font-display text-[10px] font-extrabold leading-none text-[#FBF8F0]">A</span>
        </div>
        <p className="pt-2 text-center font-ui text-caption font-semibold text-fg">{t("home.eco_work")}</p>
      </div>

      {ROLES.map((r, i) => {
        const top = r.y < 50;
        return (
          <div key={r.key} className="am-ink-in absolute flex w-[40%] flex-col items-center text-center"
            style={{ left: `${r.x}%`, top: `${r.y}%`, transform: `translate(-50%, ${top ? "calc(-100% + 24px)" : "-24px"})`, animationDelay: `${120 + i * 90}ms` }}>
            {!top && <Node Icon={r.Icon} ink={ink} seed={i} />}
            <span className={cn("block font-ui text-label font-semibold leading-tight text-fg", top ? "" : "pt-2")}>{t(`home.r_${r.key}`)}</span>
            <span className={cn("block font-ui text-caption leading-snug text-fg-2", top && "pb-2")}>{t(`home.r_${r.key}_b`)}</span>
            {top && <Node Icon={r.Icon} ink={ink} seed={i} />}
          </div>
        );
      })}
    </div></figure>
  );
}

/** A role: its icon inside an ensō, one brush circle left a little open. */
function Node({ Icon, ink, seed }: { Icon: typeof Brush; ink: string; seed: number }) {
  const start = -1.9 + seed * 1.4, sweep = 5.5;
  const pts: P[] = Array.from({ length: 40 }, (_, k) => {
    const a = start + (k / 39) * sweep, rr = 19.5 + Math.sin(k / 6 + seed) * 0.6;
    return [24 + Math.cos(a) * rr, 24 + Math.sin(a) * rr];
  });
  return (
    <span className="relative grid h-12 w-12 shrink-0 place-items-center">
      <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 h-full w-full overflow-visible">
        <path d={stroke(pts, u => 0.5 + 2.6 * Math.sin(Math.PI * u) ** 0.6 * (1 - 0.35 * u))} fill={SUMI} fillOpacity=".85" filter={`url(#${ink}-soft)`} />
      </svg>
      <Icon size={17} strokeWidth={1.6} aria-hidden className="relative text-fg-2" />
    </span>
  );
}

/** Desktop left half: the promise, what you get, and the sparrow. Fits one screen. */
export function HomeAside() {
  const { t } = useT();
  return (
    <aside className="relative hidden h-screen flex-col justify-between overflow-hidden border-r-hair border-line bg-sunken p-12 lg:flex xl:p-14">
      <div className="relative z-[1] max-w-[32rem] am-tab-in">
        <h1 className="font-display text-[clamp(44px,4.4vw,64px)] font-extrabold leading-[0.92] tracking-[-0.01em] text-fg">{t("st.hero")}</h1>
        <p className="max-w-[40ch] pt-4 font-ui text-body text-fg-2">{t("home.line")}</p>
        <div className="max-w-[27rem] pt-8"><Ecosystem /></div>
      </div>
      <Painting name="sparrow" eager sizes="40vw" className="pointer-events-none absolute -bottom-8 -right-8 h-auto max-h-[46vh] w-auto max-w-[62%] [@media(max-height:820px)]:hidden" />
    </aside>
  );
}

/** Small print under the sign-up, like a quiet colophon. */
export function HomeFooter({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <footer className={cn("mx-auto w-full max-w-[460px] flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 pb-6 font-ui text-caption text-fg-3", className)}>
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
          <h1 className="font-display text-[44px] font-extrabold leading-[0.92] tracking-[-0.01em] text-fg">{t("st.hero")}</h1>
          <p className="pt-3 font-ui text-body text-fg-2">{t("home.line")}</p>
          <div className="flex flex-col gap-3 pt-6">
            <button type="button" onClick={() => go(2)} className="am-press flex h-14 items-center justify-center gap-2 rounded-pill border-outline border-ink bg-mango font-ui text-label font-bold text-fg shadow-hard-1">
              {t("home.get_started")} <ArrowRight size={18} aria-hidden />
            </button>
            <Link href="/login" className="am-press flex h-12 items-center justify-center font-ui text-label font-semibold text-fg-2 underline underline-offset-4">{t("home.have_account")}</Link>
          </div>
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
