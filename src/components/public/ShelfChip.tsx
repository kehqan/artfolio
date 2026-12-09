"use client";
// "Your art · 3" (Main frame Y1): a small chip on public pages once a
// visitor has kept or reserved something in this browser. No account.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { useT } from "@/lib/i18n";
import { readHolds, readShelf } from "./BuyBar";

export function useShelfCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const count = () => setN(new Set([...readShelf().map(i => i.id), ...readHolds().map(h => h.code)]).size);
    count();
    window.addEventListener("am-shelf", count);
    window.addEventListener("storage", count);
    return () => { window.removeEventListener("am-shelf", count); window.removeEventListener("storage", count); };
  }, []);
  return n;
}

export function ShelfChip() {
  const { t } = useT();
  const n = useShelfCount();
  if (!n) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-nav flex justify-center">
    <Link href="/my" style={{ animation: "am-pop 420ms var(--ease-out, ease-out) both" }} className="am-press pointer-events-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill bg-ink px-3 font-ui text-caption font-bold text-on-inverse shadow-hard-1">
      <Heart size={14} aria-hidden className="fill-mango text-mango" /> {t("my.chip", { n })}
    </Link>
    </div>
  );
}
