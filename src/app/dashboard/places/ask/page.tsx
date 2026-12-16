"use client";
// Places to ask now lives on the Places page itself (Kasra 2026-12-16): a
// full page you swipe through. Old links to the deck land there.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui";

export default function AskDeckPage() {
  const router = useRouter();
  useEffect(() => { router.replace("/dashboard/places?tab=ask"); }, [router]);
  return <div className="mx-auto w-full max-w-[520px]"><Skeleton className="h-[560px] w-full rounded-card" /></div>;
}
