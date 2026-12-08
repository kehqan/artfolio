"use client";
// Swipeable photos of one work, edge to edge on a phone, with dots
// (Main frames P2, G2). Scroll snap does the swiping: no library.
import { useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n";

export function Gallery({ images, alt, className, onOpen, grow }: { images: string[]; alt: string; className?: string; onOpen?: (i: number) => void; /** target of a thumbnail growing into this page */ grow?: boolean }) {
  const { t } = useT();
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const list = images.filter(Boolean);

  const go = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  if (!list.length) {
    return <div className={cn("grid place-items-center bg-sunken text-fg-disabled", className)}><ImageIcon size={32} aria-hidden /></div>;
  }
  return (
    <div className="flex flex-col gap-2">
      <div ref={strip} onScroll={e => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        className={cn("flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-sunken [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
        {list.map((src, i) => (
          <div key={src + i} className={cn("relative h-full w-full shrink-0 snap-center", onOpen && "cursor-zoom-in")} onClick={onOpen ? () => onOpen(i) : undefined} data-grow={grow && i === 0 ? "" : undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={i ? t("pub.photo_n", { n: i + 1, total: list.length }) : alt} loading={i ? "lazy" : "eager"}
              className="absolute inset-0 h-full w-full object-contain p-4" />
          </div>
        ))}
      </div>
      {list.length > 1 && (
        <div className="flex justify-center gap-1.5">
          {list.map((_, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={t("pub.photo_n", { n: i + 1, total: list.length })} aria-current={i === at}
              className={cn("h-1.5 rounded-pill transition-all duration-base", i === at ? "w-5 bg-ink" : "w-1.5 bg-fg-disabled")} />
          ))}
        </div>
      )}
    </div>
  );
}

/** "12 Dec – 31 Jan 2027" / "12. 12. – 31. 1. 2027", "until …" / "do …". */
export function rangeLocal(locale: "cs" | "en", from?: string | null, to?: string | null) {
  const f = (d: string, year: boolean) => new Date(d + "T12:00:00").toLocaleDateString(locale === "cs" ? "cs-CZ" : "en-GB",
    locale === "cs" ? { day: "numeric", month: "numeric", ...(year ? { year: "numeric" } : {}) } : { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
  if (from && to) return `${f(from, false)} – ${f(to, true)}`;
  if (to) return `${locale === "cs" ? "do" : "until"} ${f(to, true)}`;
  if (from) return `${locale === "cs" ? "od" : "from"} ${f(from, true)}`;
  return "";
}
