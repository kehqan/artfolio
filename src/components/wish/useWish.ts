"use client";
// One kept list of Places to ask for every screen (lib/kept): the Places
// tab, the deck, a place page and Your asks all read and update the same list.
import { useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useKept, useRefresh } from "@/lib/kept";
import { useMe } from "@/lib/me";
import { keepPlace, loadWish, takeBack, unkeep, type WishPlace } from "@/lib/wish";

export function useWish() {
  const me = useMe();
  // undefined = loading, null = not set up yet (SQL not run).
  const [list, setList] = useKept<WishPlace[] | null | undefined>("wish:list", undefined);
  const refresh = useRefresh("wish", async () => { setList(await loadWish(createClient())); }, { ready: !!me });

  const patch = useCallback((id: string, fn: (p: WishPlace) => WishPlace) =>
    setList(l => (l ? l.map(p => (p.id === id ? fn(p) : p)) : l)), [setList]);

  const asked = useCallback((id: string, works: string[], pics: string[]) => patch(id, p => ({
    ...p, asked: true, skipped: false, my_works: works,
    asks: p.asked ? p.asks : p.asks + 1, faces: p.asked ? p.faces : [...pics.slice(0, 1), ...p.faces].slice(0, 3),
  })), [patch]);

  /** Keep for later, or let go. Returns false if it didn't save. */
  const keep = useCallback(async (id: string, on: boolean) => {
    if (!me) return false;
    patch(id, p => ({ ...p, kept: on, keeps: Math.max(0, p.keeps + (on === p.kept ? 0 : on ? 1 : -1)) }));
    const sb = createClient();
    const { error } = on ? await keepPlace(sb, id) : await unkeep(sb, id, me.id);
    if (error) { patch(id, p => ({ ...p, kept: !on, keeps: Math.max(0, p.keeps + (on ? -1 : 1)) })); return false; }
    return true;
  }, [patch, me]);

  const unask = useCallback(async (id: string) => {
    if (!me) return;
    patch(id, p => ({ ...p, asked: false, my_works: [], asks: Math.max(0, p.asks - 1) }));
    await takeBack(createClient(), id, me.id);
  }, [patch, me]);

  return { me, list, setList, refresh, asked, keep, unask };
}
