import { useEffect, useState } from 'react';
import type { LiveMatch } from '../types/live';
import { fetchLive } from '../services/api';

export const LIVE_MS = 30 * 1000;
/** Lineups come out about an hour before; from here on they are looked for. */
export const LINEUP_WINDOW_MS = 90 * 60 * 1000;

/** The match on screen with its players: every 30 seconds while it is played or about to start. */
export function useLiveMatch(id: string, leagueSlug: string | undefined) {
  const [live, setLive] = useState<LiveMatch | null>(null);
  const [hasFailed, setHasFailed] = useState<boolean>(false);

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
