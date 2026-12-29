import { useEffect, useRef, useState } from 'react';
import { Match } from '../types/football';
import { fetchMatchSummary, refereeFromName } from '../services/api';
import { IN_PLAY_MS, useRefresh } from './useData';

/** Completes a match with the detail ESPN publishes, and keeps it fresh while it is being played. */
export function useMatchSummary(match: Match) {
  const [summary, setSummary] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasFailed, setHasFailed] = useState<boolean>(false);
  const isLive = match.status === 'LIVE';
  const reload = useRef<() => unknown>(() => undefined);
  useRefresh(() => reload.current());

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const result = match.leagueSlug ? await fetchMatchSummary(match.leagueSlug, match.id) : null;
      if (cancelled) return;
      if (result) setSummary(result); // a failed refresh keeps the last good data
      setHasFailed(!result);
      setIsLoading(false);
    };
    reload.current = load;
    load();
    const timer = isLive
      ? setInterval(() => document.visibilityState === 'visible' && load(), IN_PLAY_MS)
      : undefined;
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [match.id, match.leagueSlug, isLive]);

  const detailed: Match = summary
    ? {
        ...match,
        detailedStats: summary.detailedStats,
        events: summary.events,
        rosters: summary.rosters,
        h2h: summary.h2h,
        stadium: summary.venue || match.stadium,
        refereeInfo: refereeFromName(summary.referee) || match.refereeInfo,
      }
    : match;

  return { match: detailed, isLoading, hasFailed: hasFailed && !summary };
}
