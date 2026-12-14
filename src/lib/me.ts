"use client";
// Who is signed in, and their role, kept for the whole visit (lib/kept), so
// screens that branch on the role (Home, tabs) never wait for it twice.
import { createClient } from "@/lib/supabase/client";
import { useCached } from "@/lib/kept";

export type Me = { id: string; role: string | null; location?: string | null };

export async function loadMe(): Promise<Me | null> {
  const sb = createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from("profiles").select("role, location").eq("id", user.id).single();
  return { id: user.id, role: (data?.role as string | null) ?? null, location: (data?.location as string | null) ?? null };
}

/** undefined while loading the very first time; null when signed out. */
export function useMe() {
  return useCached<Me | null>("me", loadMe, { freshMs: 5 * 60_000 }).data;
}
