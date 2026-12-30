import type { Match } from '../types/football';
import type { NbaGame } from '../types/nba';
import { fetchDayGames, fetchDayMatches, fetchDayTrends, fetchNbaDayPicks } from '../services/api';
import { hasKickedOff } from './dateUtils';
import { IN_PLAY_MS, PICKS_MS, QUIET_MS, useData } from './useData';

/** As old as its oldest odds. */
const dated = <T extends { updatedAt?: number | null }>(data: T) => ({ data, at: data.updatedAt ?? Date.now() });
const HOUR = 3600 * 1000; // older picks come with odds that may have moved
const picksOptions = { everyMs: () => PICKS_MS, maxAgeMs: HOUR, isPartial: (d: { isPartial?: boolean }) => Boolean(d.isPartial) };

const isMatchInPlay = (m: Match) => m.status === 'LIVE' || (m.status === 'SCHEDULED' && hasKickedOff(m.dateKey, m.kickoffTime));
const isGameInPlay = (g: NbaGame) => g.status === 'LIVE' || (g.status === 'SCHEDULED' && Date.parse(g.startsAt) <= Date.now());

export const useDayMatches = (dateKey: string) =>
  useData<Match[]>(`matches_${dateKey}`, (isFresh) => fetchDayMatches(dateKey, isFresh), {
    everyMs: (matches) => (matches?.some(isMatchInPlay) ? IN_PLAY_MS : QUIET_MS),
  });

export const useDayGames = (dateKey: string) =>
  useData<NbaGame[]>(`nba_${dateKey}`, (isFresh) => fetchDayGames(dateKey, isFresh), {
    everyMs: (games) => (games?.some(isGameInPlay) ? IN_PLAY_MS : QUIET_MS),
  });

/** null while there is nothing to review. */
export const useDayTrends = (dateKey: string | null) =>
  useData(dateKey && `trends_${dateKey}`, () => fetchDayTrends(dateKey!).then(dated), picksOptions);

export const useNbaDayPicks = (dateKey: string | null) =>
  useData(dateKey && `nbapicks_${dateKey}`, () => fetchNbaDayPicks(dateKey!).then(dated), picksOptions);
