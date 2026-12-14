// src/app/dashboard/layout.tsx
// App shell: ONE navigation only (docs/ux handoff, section 1).
// Five places per role, as a bottom tab bar on phones and the left rail on
// desktop. No second row of tabs, no top bar with search, bell or account
// menu: Inbox holds conversations, You holds your page, business and
// account. Pages a level below a tab show a small Back to that tab.
"use client";
import { useKept } from "@/lib/kept";
import { useDealPins } from "@/components/inbox/DealPins";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { applyPendingProfile } from "@/lib/pending-profile";
import {
  Home, ImageIcon, MapPin, Inbox, UserRound, LayoutGrid, Users, FolderOpen,
  ChevronLeft, ExternalLink, WifiOff, type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui";
import { Wordmark as BrandWordmark } from "@/components/brand/Wordmark";
import { JourneyProvider } from "@/components/journey/JourneyProvider";
import { I18nProvider, useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";
import { fetchJson } from "@/lib/fetch-json";

// ── Navigation model ───────────────────────────────────────────────
type Tab = {
  key: string;
  label: MessageKey;
  icon: LucideIcon;
  href: string;
  /** Other paths that belong to this tab (old addresses and drill-downs). */
  match: string[];
  /** Paths a level below this tab: they get a Back to it instead of a menu. */
  below?: string[];
};

const HOME: Tab = { key: "home", label: "tab.home", icon: Home, href: "/dashboard", match: ["/dashboard/home"] };
const INBOX: Tab = { key: "inbox", label: "tab.inbox", icon: Inbox, href: "/dashboard/inbox", match: ["/dashboard/messages"], below: ["/dashboard/inbox/deals"] };
// You: your page, your business and your account. Everything that used to
// sit in Studio's site tabs, Sales, Planner and the avatar menu.
const YOU_BELOW = [
  "/dashboard/you/settings", "/dashboard/you/updates", "/dashboard/you/profile", "/dashboard/you/invite", "/dashboard/you/notifications", "/dashboard/you/delete", "/dashboard/you/getting-paid", "/dashboard/site", "/dashboard/mystore", "/dashboard/labels", "/dashboard/sales", "/dashboard/clients",
  "/dashboard/contracts", "/dashboard/calendar", "/dashboard/tasks", "/dashboard/profile", "/dashboard/education",
  "/dashboard/analytics", "/dashboard/design-system",
];
const YOU: Tab = { key: "you", label: "tab.you", icon: UserRound, href: "/dashboard/you", match: YOU_BELOW, below: YOU_BELOW };

const PLACES_BELOW = ["/dashboard/calls", "/dashboard/scene", "/dashboard/discover", "/dashboard/pool", "/dashboard/map", "/dashboard/exhibitions"];

const ARTIST_TABS: Tab[] = [
  HOME,
  { key: "works", label: "tab.works", icon: ImageIcon, href: "/dashboard/works", match: ["/dashboard/artworks", "/dashboard/moodboard"], below: ["/dashboard/artworks"] },
  { key: "places", label: "tab.places", icon: MapPin, href: "/dashboard/places", match: ["/dashboard/looking", ...PLACES_BELOW], below: PLACES_BELOW },
  INBOX,
  YOU,
];

const VENUE_TABS: Tab[] = [
  HOME,
  { key: "walls", label: "tab.walls", icon: LayoutGrid, href: "/dashboard/walls", match: [] },
  { key: "artists", label: "tab.artists", icon: Users, href: "/dashboard/artists", match: ["/dashboard/looking", ...PLACES_BELOW], below: PLACES_BELOW },
  INBOX,
  // A venue's collection (works it owns) lives under You.
  { ...YOU, match: [...YOU_BELOW, "/dashboard/artworks"], below: [...YOU_BELOW, "/dashboard/artworks"] },
];

const CURATOR_TABS: Tab[] = [
  HOME,
  { key: "projects", label: "tab.projects", icon: FolderOpen, href: "/dashboard/projects", match: ["/dashboard/exhibitions"], below: ["/dashboard/projects"] },
  { key: "artists", label: "tab.artists", icon: Users, href: "/dashboard/artists", match: ["/dashboard/looking", "/dashboard/discover", "/dashboard/calls", "/dashboard/scene", "/dashboard/pool", "/dashboard/map"], below: ["/dashboard/discover", "/dashboard/calls", "/dashboard/scene", "/dashboard/pool", "/dashboard/map"] },
  INBOX,
  { ...YOU, match: [...YOU_BELOW, "/dashboard/artworks"], below: [...YOU_BELOW, "/dashboard/artworks"] },
];

type Role = "artist" | "venue" | "curator";
const TABS: Record<Role, Tab[]> = { artist: ARTIST_TABS, venue: VENUE_TABS, curator: CURATOR_TABS };

const startsWith = (path: string, href: string) => path === href || path.startsWith(href + "/");

function tabFor(tabs: Tab[], path: string): Tab | null {
  if (path === "/dashboard") return tabs[0];
  for (const t of tabs) {
    if (t.key === "home") { if (t.match.some(h => startsWith(path, h))) return t; continue; }
    if ([t.href, ...t.match].some(h => startsWith(path, h))) return t;
  }
  return null;
}

/** A page one level below a tab hub (You › Sales): show "‹ You". */
function backFor(tab: Tab | null, path: string): Tab | null {
  if (!tab?.below) return null;
  return path !== tab.href && tab.below.some(h => startsWith(path, h)) ? tab : null;
}

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

// ── Pieces ─────────────────────────────────────────────────────────
function RailNav({ tabs, active, username, badge }: { tabs: Tab[]; active: Tab | null; username?: string; badge: number }) {
  const { t } = useT();
  return (
    <div className="flex h-full flex-col">
      <nav aria-label={t("nav.main")} className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {tabs.map(tab => {
            const on = active?.key === tab.key;
            const Icon = tab.icon;
            const count = tab.key === "inbox" ? badge : 0;
            return (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={on ? "page" : undefined}
                  aria-label={count ? t("nav.inbox_unread", { n: count }) : undefined}
                  className={cn(
                    "am-press flex h-11 items-center gap-3 rounded-control border-outline px-3 font-ui text-body-sm font-semibold",
                    "transition-colors duration-fast ease-out", focusRing,
                    on ? "border-ink bg-mango text-on-mango shadow-hard-1" : "border-transparent text-fg-2 hover:bg-sunken hover:text-fg",
                  )}
                >
                  <Icon size={18} aria-hidden />
                  <span className="flex-1">{t(tab.label)}</span>
                  {count > 0 && <Count n={count} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {username && (
        <div className="border-t-hair border-line px-3 py-3">
          <a href={`/${username}`} target="_blank" rel="noreferrer"
            className={cn("flex h-10 items-center gap-3 rounded-control px-3 font-ui text-label font-semibold text-fg-2 hover:bg-sunken hover:text-fg", focusRing)}>
            <ExternalLink size={16} aria-hidden />
            {t("you.public_page")}
          </a>
        </div>
      )}
    </div>
  );
}

function Count({ n, className }: { n: number; className?: string }) {
  return (
    <span aria-hidden className={cn("grid h-[18px] min-w-[18px] place-items-center rounded-pill border-outline border-ink bg-mango px-1 font-ui text-[11px] font-bold leading-none text-on-mango", className)}>
      {n > 9 ? "9+" : n}
    </span>
  );
}

// Phone navigation. Tapping the tab you are already on scrolls to the top.
const FOCUS_FLOWS = ["/dashboard/artworks/new"];

function TabBar({ tabs, active, pathname, hidden, badge }: { tabs: Tab[]; active: Tab | null; pathname: string; hidden: boolean; badge: number }) {
  const { t } = useT();
  return (
    <nav
      aria-label={t("nav.main")}
      aria-hidden={hidden || undefined}
      className={cn(
        "fixed inset-x-0 bottom-0 z-nav border-t-hair border-line bg-surface lg:hidden",
        "pb-[env(safe-area-inset-bottom)] transition-transform duration-base ease-out",
        hidden && "pointer-events-none translate-y-full",
      )}
    >
      <ul className="mx-auto grid h-[var(--shell-tabbar)] max-w-[560px] px-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map(tab => {
          const on = active?.key === tab.key;
          const Icon = tab.icon;
          const count = tab.key === "inbox" ? badge : 0;
          return (
            <li key={tab.key} className="flex">
              <Link
                href={tab.href}
                tabIndex={hidden ? -1 : undefined}
                aria-current={on ? "page" : undefined}
                aria-label={count ? t("nav.inbox_unread", { n: count }) : undefined}
                onClick={e => { if (pathname === tab.href) { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); } }}
                className={cn("group flex flex-1 select-none flex-col items-center justify-center gap-1 rounded-control [-webkit-tap-highlight-color:transparent]", focusRing)}
              >
                <span aria-hidden className={cn(
                  "relative grid h-7 w-12 place-items-center rounded-pill border-outline transition-[background-color,border-color,transform] duration-fast ease-out group-active:scale-90",
                  on ? "border-ink bg-mango text-on-mango" : "border-transparent text-fg-3",
                )}>
                  <Icon size={20} strokeWidth={on ? 2.4 : 2} />
                  {count > 0 && <Count n={count} className="absolute -right-1 -top-1.5" />}
                </span>
                <span className={cn("font-ui text-caption leading-none", on ? "font-bold text-fg" : "font-semibold text-fg-3")}>{t(tab.label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function OfflineStrip() {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="am-tab-in sticky top-0 z-nav flex items-center gap-2 bg-inverse px-4 py-2 font-ui text-label font-semibold text-on-inverse lg:pl-[calc(var(--shell-rail)+2rem)]">
      <WifiOff size={15} aria-hidden /> {t("common.offline")}
    </div>
  );
}

// ── Layout ─────────────────────────────────────────────────────────
type Profile = { full_name?: string; role?: string; avatar_url?: string; username?: string };

function roleOf(p: Profile | null): Role {
  if (p?.role === "venue" || p?.role === "gallery") return "venue";
  if (p?.role === "curator") return "curator";
  return "artist";
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useT();
  // Kept for the visit (lib/kept): a reload doesn't flash the wrong tabs.
  const [profile, setProfile] = useKept<Profile | null>("shell:profile", null);
  const [unread, setUnread] = useKept<number>("shell:unread", 0);
  // Deals waiting on me count on the Inbox badge too (they sit on top of Inbox).
  const pins = useDealPins();
  const badge = unread + (pins?.mine.length ?? 0);
  // The phone keyboard is up: hide the tab bar so it doesn't ride on top of it.
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      // Confirmed their email on another device: save what they told us at sign-up.
      await applyPendingProfile(supabase, user);
      supabase.from("profiles").select("full_name,role,avatar_url,username").eq("id", user.id).single()
        .then(({ data }) => setProfile(data));
      loadUnread();
    });
    const interval = setInterval(loadUnread, 30000);
    return () => clearInterval(interval);
  }, []);

  async function loadUnread() {
    try {
      if (document.hidden) return; // no polling in a background tab
      const data = await fetchJson("/api/conversations");
      setUnread((data.conversations || []).reduce((sum: number, c: any) => sum + (c.unread_count || 0), 0));
    } catch {}
  }

  useEffect(() => {
    const NOT_TYPED = ["checkbox", "radio", "button", "submit", "reset", "range", "file", "color", "image"];
    const isField = (el: Element | null) =>
      el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ||
      (el instanceof HTMLInputElement && !NOT_TYPED.includes(el.type)) ||
      (el instanceof HTMLElement && el.isContentEditable);
    function onIn(e: FocusEvent) { if (isField(e.target as Element)) setTyping(true); }
    // Wait a beat: moving from one field to the next shouldn't flash the bar.
    function onOut() { setTimeout(() => setTyping(isField(document.activeElement)), 80); }
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);

  const role = roleOf(profile);
  const tabs = TABS[role];
  const active = tabFor(tabs, pathname);
  const back = backFor(active, pathname);
  // Step-by-step flows own the whole screen: no tab bar to cover their buttons
  // or to lose a half-made work with one stray tap. Back still leads out.
  const focus = FOCUS_FLOWS.some(r => pathname === r || pathname.startsWith(`${r}/`));

  // Motion explains where you went: another tab crossfades in, a deeper
  // page in the same tab arrives from the right.
  const prev = useRef<{ path: string; tab: string | null }>({ path: pathname, tab: active?.key ?? null });
  const depth = (p: string) => p.split("/").filter(Boolean).length;
  const sameTab = prev.current.path !== pathname && prev.current.tab === (active?.key ?? null);
  // Deeper arrives from the right; Back (shallower) slides in from the left.
  const motion = sameTab && depth(pathname) > depth(prev.current.path) ? "am-push-in"
    : sameTab && depth(pathname) < depth(prev.current.path) ? "am-push-back" : "am-tab-in";
  useEffect(() => { prev.current = { path: pathname, tab: active?.key ?? null }; }, [pathname, active?.key]);

  return (
    <div className="am-shell min-h-screen bg-page" data-typing={typing || focus || undefined}>
      {/* ── RAIL (desktop) ── */}
      <aside className="fixed inset-y-0 left-0 z-nav hidden w-rail flex-col border-r-hair border-line bg-surface lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b-hair border-line px-6">
          <BrandWordmark href="/dashboard" />
        </div>
        <RailNav tabs={tabs} active={active} username={role === "curator" ? undefined : profile?.username} badge={badge} />
      </aside>

      <div className="lg:pl-rail">
        <OfflineStrip />
        {/* ── PAGE ── */}
        <main className="mx-auto max-w-content px-4 pb-[calc(1.5rem+var(--tabbar-space))] pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:py-8">
          {back && (
            <Link href={back.href}
              className={cn("am-press -ml-2 mb-2 inline-flex h-9 items-center gap-0.5 rounded-pill pl-1 pr-3 font-ui text-label font-semibold text-fg-2 hover:bg-sunken hover:text-fg", focusRing)}>
              <ChevronLeft size={18} aria-hidden /> {t(back.label)}
            </Link>
          )}
          <JourneyProvider>
            <div key={pathname} className={motion}>{children}</div>
          </JourneyProvider>
        </main>
      </div>

      {/* ── TAB BAR (phones) ── */}
      <TabBar tabs={tabs} active={active} pathname={pathname} hidden={typing || focus} badge={badge} />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <Shell>{children}</Shell>
    </I18nProvider>
  );
}
