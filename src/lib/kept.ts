"use client";
// Keep what the person has already seen.
//
// Every screen used to start from nothing when it opened: switch from Works
// to Inbox and back, and Works showed skeletons again while it asked the
// database for the same rows it had a second ago. Apps like Uber Eats or
// Bolt Food never do that: a screen you have seen opens instantly with what
// you saw, and quietly updates if something changed.
//
// This file is that memory, for the whole browser tab:
//
//   const [works, setWorks] = useKept<Work[] | null>("works", null);
//   useRefresh("works", load);   // load() fetches and calls setWorks(...)
//
// - useKept is useState that outlives the screen. The first render after a
//   tab switch already has the last value, so nothing blanks or jumps.
// - useRefresh runs load() when the screen opens, but in the background:
//   the kept data stays on screen while it runs. It skips the trip if the
//   data was fetched a few seconds ago (flicking between tabs costs nothing),
//   and refreshes when the person comes back to the browser tab.
// - Kept values live in memory; JSON-friendly ones (arrays, plain objects)
//   are also copied to sessionStorage, so a page reload opens instantly too.
//   sessionStorage dies with the browser tab, so nothing outlives the visit.
// - Signing out, or a different person signing in, wipes all of it.
import { useCallback, useEffect, useRef, useSyncExternalStore, type SetStateAction } from "react";
import { createClient } from "@/lib/supabase/client";
import { onWrite } from "@/lib/write-signal";

type Entry = { value: unknown; at: number };

const store = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const fetchedAt = new Map<string, number>();
const inflight = new Map<string, Promise<unknown>>();

const SS_PREFIX = "am_kept:";
const SS_OWNER = "am_kept_owner";
/** A screen opened again within this long reuses what it has without asking. */
export const FRESH_MS = 15_000;
/** Coming back to the browser tab after this long refreshes the open screen. */
const FOCUS_MS = 30_000;

const isBrowser = () => typeof window !== "undefined";

function emit(key: string) {
  listeners.get(key)?.forEach(l => l());
}

/** Only plain JSON (arrays, plain objects, strings, numbers) is copied to
 *  sessionStorage; a Map, Set or Date inside would come back broken. */
function persistable(v: unknown, depth = 0): boolean {
  if (v === null) return true;
  if (v === undefined) return depth > 0;
  const t = typeof v;
  if (t === "string" || t === "number" || t === "boolean") return true;
  if (t !== "object" || depth > 12) return false;
  if (Array.isArray(v)) return v.every(x => persistable(x, depth + 1));
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.values(v as Record<string, unknown>).every(x => persistable(x, depth + 1));
}

function readSession(key: string): Entry | undefined {
  if (!isBrowser()) return undefined;
  try {
    const raw = sessionStorage.getItem(SS_PREFIX + key);
    if (!raw) return undefined;
    const e = JSON.parse(raw) as Entry;
    return e && typeof e === "object" && "value" in e ? e : undefined;
  } catch { return undefined; }
}

function writeSession(key: string, e: Entry) {
  if (!isBrowser()) return;
  try {
    if (persistable(e.value)) sessionStorage.setItem(SS_PREFIX + key, JSON.stringify(e));
    else sessionStorage.removeItem(SS_PREFIX + key);
  } catch { /* full or private mode: memory still works */ }
}

function get(key: string): Entry | undefined {
  let e = store.get(key);
  if (!e) {
    e = readSession(key);
    if (e) store.set(key, e);
  }
  return e;
}

/** Read a kept value outside React (undefined when nothing is kept). */
export function peek<T>(key: string): T | undefined {
  return get(key)?.value as T | undefined;
}

/** Set a kept value from anywhere (a sheet that saved something, say). */
export function keep<T>(key: string, value: SetStateAction<T>, fallback?: T) {
  const prev = (get(key)?.value ?? fallback) as T;
  const next = typeof value === "function" ? (value as (p: T) => T)(prev) : value;
  if (Object.is(next, prev) && store.has(key)) return;
  const e = { value: next, at: Date.now() };
  store.set(key, e);
  writeSession(key, e);
  emit(key);
}

/** Forget keys (exact, or every key starting with `prefix*`). The next open fetches again. */
export function forget(...keys: string[]) {
  for (const k of keys) {
    const all = k.endsWith("*") ? Array.from(new Set(Array.from(store.keys()).concat(Array.from(fetchedAt.keys())))).filter(x => x.startsWith(k.slice(0, -1))) : [k];
    for (const key of all) fetchedAt.delete(key);
  }
}

/** Wipe everything (sign out, or a different person signed in). */
export function forgetAll() {
  const keys = Array.from(store.keys());
  store.clear();
  fetchedAt.clear();
  inflight.clear();
  if (isBrowser()) {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SS_PREFIX)) sessionStorage.removeItem(k);
      }
    } catch { /* ignore */ }
  }
  keys.forEach(emit);
}

/**
 * useState that outlives the screen. Same shape as useState: [value, set].
 * `initial` is used only when nothing is kept yet.
 */
export function useKept<T>(key: string, initial: T): [T, (v: SetStateAction<T>) => void] {
  const initialRef = useRef(initial);
  const subscribe = useCallback((l: () => void) => {
    let set = listeners.get(key);
    if (!set) listeners.set(key, (set = new Set()));
    set.add(l);
    return () => { set!.delete(l); };
  }, [key]);
  const snapshot = () => {
    const e = get(key);
    return (e ? e.value : initialRef.current) as T;
  };
  // The server render has no kept data; React swaps in the kept value
  // right after hydration, before the person sees anything.
  const value = useSyncExternalStore(subscribe, snapshot, () => initialRef.current);
  const set = useCallback((v: SetStateAction<T>) => keep<T>(key, v, initialRef.current), [key]);
  return [value, set];
}

/**
 * Run `load` when the screen opens, in the background, unless `key` was
 * loaded in the last FRESH_MS. Also runs when the person comes back to the
 * browser tab after a while. Two screens asking for the same key at once
 * share one trip. Returns a `refresh()` that always runs.
 *
 * `load` should fetch and put the result in useKept state itself. Pass
 * `ready: false` to wait (no user id yet, say).
 */
export function useRefresh(key: string, load: () => unknown, opts: { ready?: boolean; freshMs?: number } = {}) {
  const { ready = true, freshMs = FRESH_MS } = opts;
  const loadRef = useRef(load);
  loadRef.current = load;

  const run = useCallback((force: boolean) => {
    const last = fetchedAt.get(key) ?? 0;
    if (!force && Date.now() - last < freshMs) return inflight.get(key) ?? Promise.resolve();
    const running = inflight.get(key);
    if (running && !force) return running;
    fetchedAt.set(key, Date.now());
    const p = Promise.resolve()
      .then(() => loadRef.current())
      .catch(err => { fetchedAt.delete(key); throw err; })
      .finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
    inflight.set(key, p);
    return p;
  }, [key, freshMs]);

  useEffect(() => {
    if (!ready) return;
    run(false).catch(() => { /* the screen shows what it has */ });
  }, [ready, run]);

  useEffect(() => {
    if (!ready || !isBrowser()) return;
    const onBack = () => {
      if (document.visibilityState !== "visible") return;
      const last = fetchedAt.get(key) ?? 0;
      if (Date.now() - last > FOCUS_MS) run(true).catch(() => {});
    };
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, [ready, key, run]);

  return useCallback(() => run(true), [run]);
}

/**
 * The common case in one call: fetch with `fetcher`, keep the result under
 * `key`, show the kept result instantly next time. `data` is undefined only
 * the very first time (show a skeleton then).
 */
export function useCached<T>(key: string | null, fetcher: () => Promise<T>, opts: { freshMs?: number } = {}) {
  const k = key ?? "\u0000none";
  const [data, setData] = useKept<T | undefined>(k, undefined);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const refresh = useRefresh(k, async () => { setData(await fetcherRef.current()); }, { ready: key !== null, freshMs: opts.freshMs });
  return { data, setData, refresh, loading: data === undefined };
}

// After any save, every kept screen counts as out of date: it still opens
// instantly with what it had, and refreshes in the background.
onWrite(() => fetchedAt.clear());

// Wipe kept data when the signed-in person changes. The owner id is stored
// next to the data, so a reload by someone else on the same tab starts clean.
if (isBrowser()) {
  try {
    const sb = createClient();
    sb.auth.onAuthStateChange((event, session) => {
      const id = session?.user?.id ?? "";
      let owner = "";
      try { owner = sessionStorage.getItem(SS_OWNER) || ""; } catch { /* ignore */ }
      if (event === "SIGNED_OUT" || (owner && id && owner !== id)) forgetAll();
      try {
        if (id) sessionStorage.setItem(SS_OWNER, id);
        else if (event === "SIGNED_OUT") sessionStorage.removeItem(SS_OWNER);
      } catch { /* ignore */ }
    });
  } catch { /* no Supabase env (build): nothing to watch */ }
}
