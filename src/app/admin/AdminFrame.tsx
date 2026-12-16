"use client";
// The admin's own frame: a quiet top bar with the admin's places.
// Only Kasra (role admin) with a fresh authenticator code gets here;
// middleware and the database (is_admin()) both check.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Lock, ScrollText } from "lucide-react";
import { MangoMark } from "@/components/brand/MangoMark";
import { cn } from "@/components/ui";

// Seven places, flat. Site holds the home page editor and the widget library.
const PLACES = [
  { href: "/admin/today", label: "Today" },
  { href: "/admin/people", label: "People" },
  { href: "/admin/works", label: "Works" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/places", label: "Places" },
  { href: "/admin/calls", label: "Open calls" },
  { href: "/admin/home", label: "Site", also: ["/admin/widgets"] },
];

const SITE = [
  { href: "/admin/home", label: "Home page" },
  { href: "/admin/widgets", label: "Widget library" },
];

// New reports, for the count on the top bar. Read once per page.
function useNewReports() {
  const [n, setN] = useState(0);
  useEffect(() => {
    createClient().from("content_reports").select("id", { count: "exact", head: true }).eq("status", "new")
      .then(r => setN(r.error ? 0 : r.count || 0), () => setN(0));
  }, []);
  return n;
}

export default function AdminFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const reports = useNewReports();
  // Lock = sign out here. The code is asked again on the next visit.
  const lock = () => { createClient().auth.signOut({ scope: "local" }).finally(() => window.location.replace("/login")); };
  return (
    <div className="min-h-screen bg-page font-ui text-fg [&_button]:font-ui">
      <header className="sticky top-0 z-30 border-b-hair border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-6 px-4 sm:px-6">
          <Link href="/admin/today" className="flex shrink-0 items-center gap-2">
            <MangoMark size={22} />
            <span className="font-display text-[20px] font-extrabold leading-none">Admin</span>
          </Link>
          <nav aria-label="Admin" className="-mb-px flex h-full min-w-0 flex-1 gap-1 overflow-x-auto">
            {PLACES.map(p => {
              const on = [p.href, ...(p.also || [])].some(h => path.startsWith(h));
              return (
                <Link key={p.href} href={p.href} aria-current={on ? "page" : undefined}
                  className={cn("flex h-full items-center whitespace-nowrap border-b-2 px-3 text-label font-semibold transition-colors",
                    on ? "border-ink text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
                  {p.label}
                  {p.href === "/admin/reports" && reports > 0 && (
                    <span className="ml-1.5 rounded-pill border-hair border-ink bg-mango px-1.5 text-caption font-bold leading-[18px] tabular-nums" aria-label={`${reports} new`}>{reports}</span>
                  )}
                </Link>
              );
            })}
          </nav>
          <Link href="/admin/log" aria-current={path.startsWith("/admin/log") ? "page" : undefined}
            className={cn("flex shrink-0 items-center gap-1.5 text-label font-semibold hover:text-fg", path.startsWith("/admin/log") ? "text-fg" : "text-fg-3")}>
            <ScrollText size={14} aria-hidden /> Log
          </Link>
          <button type="button" onClick={lock} title="Sign out; admin asks for the code again next time"
            className="flex shrink-0 items-center gap-1.5 text-label font-semibold text-fg-3 hover:text-fg">
            <Lock size={14} aria-hidden /> Lock
          </button>
          <Link href="/dashboard" className="hidden shrink-0 items-center gap-1.5 text-label font-semibold text-fg-3 hover:text-fg sm:flex">
            <ArrowLeft size={14} aria-hidden /> Back to the app
          </Link>
        </div>
      </header>
      {SITE.some(x => path.startsWith(x.href)) && (
        <nav aria-label="Site" className="mx-auto flex max-w-[1320px] gap-2 px-4 pt-4 sm:px-6">
          {SITE.map(x => (
            <Link key={x.href} href={x.href} aria-current={path.startsWith(x.href) ? "page" : undefined}
              className={cn("flex h-9 items-center rounded-pill border-outline px-4 text-label font-bold",
                path.startsWith(x.href) ? "border-ink bg-ink text-on-inverse" : "border-line bg-surface text-fg-2 hover:text-fg")}>
              {x.label}
            </Link>
          ))}
        </nav>
      )}
      {children}
    </div>
  );
}
