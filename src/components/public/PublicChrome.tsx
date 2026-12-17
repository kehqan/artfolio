"use client";
import { useState, type ReactNode } from "react";
import { ImageIcon, Menu as MenuIcon, X } from "lucide-react";
import { ButtonLink, cn } from "@/components/ui";
import { Wordmark } from "@/components/brand/Wordmark";
import { formatMoney } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { MessageKey } from "@/i18n/en";

/** Page column for public pages, same width as the dashboard content column. */
export const publicWrap = "mx-auto w-full max-w-content px-4 sm:px-6 lg:px-8";

/** Underlined text link used across public pages. */
export const textLink =
  "inline-flex items-center gap-1.5 font-ui text-label font-semibold text-fg underline decoration-line-strong underline-offset-4 hover:decoration-ink";

const NAV: [MessageKey, string][] = [
  ["pub.nav_explore", "/explore"],
  ["pub.nav_about", "/about"],
  ["pub.nav_venues", "/about#venues"],
];

/**
 * Sticky public header: wordmark, main links, sign in and the one primary action.
 * When signedIn, "Sign in" is replaced by a link back to the dashboard.
 */
export function PublicHeader({ action, signedIn = false }: { action?: ReactNode; signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  return (
    <header className="sticky top-0 z-nav border-b-hair border-line bg-surface">
      <div className={cn(publicWrap, "flex h-header items-center gap-6")}>
        <Wordmark />
        <nav aria-label={t("pub.nav_main")} className="hidden items-center gap-1 md:flex">
          {NAV.map(([label, href]) => (
            <a key={href} href={href} className="rounded-pill px-3 py-2 font-ui text-label font-semibold text-fg-2 hover:bg-sunken hover:text-fg">{t(label)}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            action ?? <ButtonLink href="/dashboard" variant="secondary">{t("pub.open_studio")}</ButtonLink>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" className="hidden sm:inline-flex">{t("pub.sign_in")}</ButtonLink>
              {action ?? <ButtonLink href="/register" variant="primary">{t("pub.get_started")}</ButtonLink>}
            </>
          )}
          <button
            type="button"
            aria-label={open ? t("pub.menu_close") : t("pub.menu_open")}
            aria-expanded={open}
            onClick={() => setOpen(o => !o)}
            className="grid h-10 w-10 place-items-center rounded-pill text-fg-2 hover:bg-sunken md:hidden"
          >
            {open ? <X size={18} aria-hidden /> : <MenuIcon size={18} aria-hidden />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label={t("pub.nav_main")} className="border-t-hair border-line px-4 py-3 md:hidden">
          {[...NAV, (signedIn ? ["pub.your_studio", "/dashboard"] : ["pub.sign_in", "/login"]) as [MessageKey, string]].map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="block rounded-control px-3 py-2.5 font-ui text-body font-semibold text-fg hover:bg-sunken">{t(label)}</a>
          ))}
        </nav>
      )}
    </header>
  );
}

const FOOTER: [MessageKey, [MessageKey, string][]][] = [
  ["pub.f_platform", [["pub.nav_explore", "/explore"], ["pub.nav_about", "/about"]]],
  ["pub.f_account", [["pub.f_create", "/register"], ["pub.sign_in", "/login"]]],
  ["pub.f_legal", [["pub.f_privacy", "/privacy"], ["pub.f_terms", "/terms"], ["pub.f_report", "/report"]]],
];

export function PublicFooter() {
  const { t } = useT();
  return (
    <footer className="border-t-hair border-line bg-page">
      <div className={cn(publicWrap, "flex flex-col gap-8 py-10 md:flex-row md:justify-between")}>
        <div className="flex max-w-[320px] flex-col gap-3">
          <Wordmark />
          <p className="font-ui text-body-sm text-fg-3">{t("pub.f_tag")}</p>
        </div>
        <div className="grid grid-cols-2 gap-x-12 gap-y-2 font-ui text-body-sm sm:grid-cols-3">
          {FOOTER.map(([title, links]) => (
            <div key={title} className="flex flex-col gap-2">
              <span className="mb-1 font-semibold text-fg">{t(title)}</span>
              {links.map(([label, href]) => <a key={href} href={href} className="text-fg-2 hover:text-fg">{t(label)}</a>)}
            </div>
          ))}
        </div>
      </div>
      <div className={cn(publicWrap, "border-t-hair border-line py-5 font-ui text-caption text-fg-3")} suppressHydrationWarning>
        © {new Date().getFullYear()} Artomango
      </div>
    </footer>
  );
}

/** Artwork on a mat: never cropped, never covered. Give it a size or aspect via className. */
export function Mat({ src, alt, className, pad = "p-3" }: { src?: string | null; alt: string; className?: string; pad?: string }) {
  return (
    // Square corners always: a work is a rectangle (callers' rounded-* dropped).
    <div className={cn("relative overflow-hidden bg-sunken", className?.split(/\s+/).filter(c => !/^(\w+:)?rounded/.test(c)).join(" "))}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" className={cn("absolute inset-0 h-full w-full object-contain", pad)} />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-fg-disabled"><ImageIcon size={28} aria-hidden /></div>
      )}
    </div>
  );
}

/** Price formatting shared by public pages. */
/** Prague first: "2 500 Kč" in both languages (see lib/format). */
export function formatPrice(value?: number | null, currency?: string | null) {
  if (value == null) return "";
  return formatMoney(value, currency) ?? "";
}
