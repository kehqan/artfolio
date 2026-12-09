"use client";
// The home page (artomango.com) is the front door and nothing else: one
// screen on a computer, three swipeable screens on a phone (promise, what you
// get, sign up). No scrolling, no feed, no marketing sections. The sign-up
// itself is the same flow as /start, so a visitor never leaves the page.
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Painting } from "@/components/brand/Painting";
import { LangSwitch } from "@/components/public/BuyBar";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

const VALUES = [1, 2, 3] as const;

function Values({ compact }: { compact?: boolean }) {
  const { t } = useT();
  return (
    <ol className="flex flex-col border-t-hair border-line">
      {VALUES.map(n => (
        <li key={n} className={cn("grid grid-cols-[2rem_minmax(0,1fr)] gap-3 border-b-hair border-line", compact ? "py-3" : "py-4 [@media(max-height:700px)]:py-2.5")}>
          <span className="font-display text-h3 font-extrabold leading-none text-fg-3">{n}</span>
          <span>
            <span className="block font-ui text-label font-semibold text-fg">{t(`home.v${n}_t`)}</span>
            <span className="block pt-0.5 font-ui text-body-sm text-fg-2">{t(`home.v${n}_b`)}</span>
          </span>
        </li>
      ))}
    </ol>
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
        <div className="max-w-[26rem] pt-8"><Values /></div>
      </div>
      <Painting name="sparrow" eager sizes="40vw" className="pointer-events-none absolute -bottom-8 -right-8 h-auto max-h-[52vh] w-auto max-w-[70%]" />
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
  const labels = [t("home.page1"), t("home.page2"), t("st.start_title")];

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
          <div aria-hidden className="relative h-36 min-h-[56px] shrink [@media(max-height:700px)]:h-20" style={drift(1)}>
            <Painting name="blossom" sizes="80vw" className="absolute -right-8 -top-2 h-auto w-[86%] max-w-[380px] [@media(max-height:700px)]:w-[62%]" />
          </div>
          <h2 className="font-display text-[36px] font-extrabold leading-[0.95] text-fg">{t("home.p2_title")}</h2>
          <div className="pt-5 [@media(max-height:700px)]:pt-3"><Values /></div>
          <p className="pt-4 [@media(max-height:700px)]:pt-2 font-ui text-body-sm text-fg-3">{t("home.free")}</p>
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
