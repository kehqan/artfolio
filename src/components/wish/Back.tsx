"use client";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useT } from "@/lib/i18n";

/** "‹ Places" above a Places sub-screen. */
export function BackToPlaces({ href = "/dashboard/places", label }: { href?: string; label?: string }) {
  const { t } = useT();
  return (
    <Link href={href} className="inline-flex items-center gap-1 self-start pt-1 font-ui text-body-sm font-semibold text-fg-2 hover:text-fg">
      <ChevronLeft size={18} aria-hidden /> {label || t("places.title")}
    </Link>
  );
}
