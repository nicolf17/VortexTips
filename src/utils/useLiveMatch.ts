import { useEffect, useRef, useState } from 'react';
import type { LiveMatch } from '../types/live';
import { fetchLive } from '../services/api';
import { LINEUP_WINDOW_MS } from './alerts';
import { IN_PLAY_MS, useRefresh } from './useData';

export const LIVE_MS = IN_PLAY_MS;

/** The match on screen with its players: every 20 seconds while it is played or about to start. */
export function useLiveMatch(id: string, leagueSlug: string | undefined) {
  const [live, setLive] = useState<LiveMatch | null>(null);
  const [hasFailed, setHasFailed] = useState<boolean>(false);
  const reload = useRef<() => unknown>(() => undefined);
  useRefresh(() => reload.current());

  useEffect(() => {
    if (!leagueSlug) {
      setHasFailed(true);
      return;
    }
    let cancelled = false;
    let latest: LiveMatch | null = null;
    const load = () =>
      fetchLive([{ id, leagueSlug }])
        .then(([match]) => {
          if (cancelled) return;
          if (match) setLive((latest = match)); // a failed refresh keeps the last good data
          setHasFailed(!match);
        })
        .catch((e) => {
          console.error('Live match not loaded:', e);
          if (!cancelled) setHasFailed(true);
        });
    reload.current = load;
    load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const isFar = latest?.state === 'pre' && Date.parse(latest.startsAt) - Date.now() > LINEUP_WINDOW_MS;
      if (latest?.state !== 'post' && !isFar) load();
    }, LIVE_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, leagueSlug]);

  return { live, hasFailed };
}
