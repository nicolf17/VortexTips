import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** What was loaded and when the server had it. */
export interface Dated<T> {
  data: T;
  at: number;
}

// ---- Pull to refresh: whatever is on screen registers how to reload itself ----
const reloads = new Set<() => unknown>();

export function useRefresh(reload: () => unknown) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(() => {
    const run = () => latest.current();
    reloads.add(run);
    return () => void reloads.delete(run);
  }, []);
}

export const refreshAll = () => Promise.allSettled([...reloads].map((run) => run()));

// ---- Last known data, so the app opens with something while the new data arrives ----
const PREFIX = 'vortextips_last_';
const MAX_SAVED = 6; // the saved picks share the same storage, which is small
const MAX_AGE_MS = 12 * 3600 * 1000;
const known = new Map<string, Dated<any>>();

function readLast<T>(key: string, maxAgeMs: number): Dated<T> | null {
  let last = known.get(key) || null;
  if (!last) {
    try {
      last = JSON.parse(localStorage.getItem(PREFIX + key) || 'null');
    } catch {
      last = null;
    }
  }
  return last && Date.now() - last.at < maxAgeMs ? last : null;
}

function saveLast(key: string, value: Dated<unknown>, isMemoryOnly: boolean) {
  known.set(key, value);
  if (isMemoryOnly) return;
  try {
    const index: string[] = JSON.parse(localStorage.getItem(`${PREFIX}index`) || '[]').filter((k: string) => k !== key);
    for (const old of index.splice(MAX_SAVED - 1)) localStorage.removeItem(PREFIX + old);
    localStorage.setItem(`${PREFIX}index`, JSON.stringify([key, ...index]));
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch (e) {
    localStorage.removeItem(PREFIX + key);
    console.error('Last data not saved:', e);
  }
}

// ---- Loading ----
export const IN_PLAY_MS = 20 * 1000;
export const QUIET_MS = 2 * 60 * 1000;
export const PICKS_MS = 10 * 60 * 1000;
const OLD_MS = 30 * 1000;
const TICK_MS = 5 * 1000;
const MAX_PARTS = 30;

interface Options<T> {
  /** How often it is loaded again while the app is on screen. */
  everyMs: (data: T | null) => number;
  /** Older saved data is not shown. */
  maxAgeMs?: number;
  isMemoryOnly?: boolean;
  /** The answer is not complete: it is asked for again until it is. */
  isPartial?: (data: T) => boolean;
}

/** Shows the last known data at once and replaces it when the new one arrives. A failed refresh keeps what there was. */
export function useData<T>(key: string | null, load: (isFresh: boolean) => Promise<Dated<T>>, options: Options<T>) {
  const { maxAgeMs = MAX_AGE_MS, isMemoryOnly = false } = options;
  const [loaded, setLoaded] = useState<{ key: string; value: Dated<T> } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(key);

  const last = useMemo(() => (key ? readLast<T>(key, maxAgeMs) : null), [key]);
  const value = loaded && loaded.key === key ? loaded.value : last;

  const latest = useRef({ key, load, options, data: value?.data ?? null });
  latest.current = { key, load, options, data: value?.data ?? null };
  const running = useRef<{ key: string; isFresh: boolean; done: Promise<void> } | null>(null);
  const lastTry = useRef(0);

  const reload = useCallback((isFresh = true): Promise<void> => {
    const { key: k, load: request } = latest.current;
    if (!k) return Promise.resolve();
    const current = running.current;
    if (current?.key === k && (current.isFresh || !isFresh)) return current.done;
    const isCurrent = () => latest.current.key === k; // answers for a day the user already left are only saved
    const isPartial = (data: T) => latest.current.options.isPartial?.(data) ?? false;
    const show = (value: Dated<T>) => {
      // A complete answer stays on screen until the new one is complete too
      const before = isPartial(value.data) ? readLast<T>(k, maxAgeMs) : null;
      if (before && !isPartial(before.data)) return;
      saveLast(k, value, isMemoryOnly);
      if (!isCurrent()) return;
      setLoaded((prev) => (prev?.key === k && prev.value.at > value.at ? prev : { key: k, value }));
      setFailed(null);
    };
    const run = async () => {
      try {
        let answer = await request(isFresh);
        show(answer);
        for (let i = 0; i < MAX_PARTS && isCurrent() && isPartial(answer.data); i++) show((answer = await request(true)));
        // The shared copy answers at once but may be old: ask for the current data right after
        if (!isFresh && Date.now() - answer.at > OLD_MS) show(await request(true));
      } catch (e) {
        console.error(`"${k}" not loaded:`, e);
        if (isCurrent()) setFailed({ key: k, message: e instanceof Error ? e.message : 'No se pudieron cargar los datos.' });
      }
    };
    lastTry.current = Date.now();
    setLoadingKey(k);
    const mine = { key: k, isFresh, done: run() };
    running.current = mine;
    mine.done = mine.done.then(() => {
      if (running.current !== mine) return;
      running.current = null;
      setLoadingKey(null);
    });
    return mine.done;
  }, []);

  useEffect(() => {
    if (key) reload(false);
  }, [key]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastTry.current >= latest.current.options.everyMs(latest.current.data)) reload();
    };
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener('visibilitychange', tick); // coming back to the app
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  useRefresh(reload);

  return {
    data: value?.data ?? null,
    at: value?.at ?? null,
    isLoading: key !== null && (loadingKey === key || (!value && failed?.key !== key)),
    error: failed && failed.key === key ? failed.message : '',
    reload,
  };
}
