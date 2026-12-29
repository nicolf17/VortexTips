import { useCallback, useEffect, useRef, useState } from 'react';
import { Match, PickStatus, SavedPick } from '../types/football';
import type { NbaGame } from '../types/nba';
import { fetchMatchRecord, fetchNbaRecord } from '../services/api';
import { hasKickedOff } from './dateUtils';
import { nbaLabel, settleNba } from './nba';
import { pickLabel, settlePick } from './trends';
import { useRefresh } from './useData';

const STORAGE_KEY = 'vortextips_picks';
const CHECK_MS = 5 * 60 * 1000;
const MATCH_MS = 105 * 60 * 1000; // no match ends sooner

/** What a pick needs to know about its match, football or NBA. */
export type PickMatch = Pick<Match, 'id' | 'status' | 'leagueSlug' | 'dateKey' | 'kickoffTime' | 'startTime'> & {
  homeTeam: { name: string };
  awayTeam: { name: string };
};

export const nbaPickMatch = (game: NbaGame): PickMatch => ({
  id: game.id, status: game.status === 'SCHEDULED' ? 'SCHEDULED' : 'FINISHED', leagueSlug: 'nba', dateKey: game.dateKey, kickoffTime: game.kickoffTime,
  homeTeam: { name: game.home.name }, awayTeam: { name: game.away.name },
});

export const labelOf = (s: SavedPick['selection'], homeName: string, awayName: string): string =>
  s.kind === 'nba' ? nbaLabel(s, homeName, awayName) : pickLabel(s, homeName, awayName);

export type NewPick = {
  match: PickMatch;
  selection: SavedPick['selection'];
  label: string;
  hits: number;
  games: number;
  odd: number | null;
  stake: number | null;
  source: SavedPick['source'];
};

const load = (): SavedPick[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

/** Saved picks, kept in this browser and settled with the published result. */
export function usePicks() {
  const [picks, setPicks] = useState<SavedPick[]>(load);
  const latest = useRef(picks);
  latest.current = picks;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(picks));
    } catch (e) {
      console.error('Picks not saved:', e);
    }
  }, [picks]);

  const update = useCallback(
    (id: string, change: Partial<SavedPick>) => setPicks((prev) => prev.map((p) => (p.id === id ? { ...p, ...change } : p))),
    []
  );

  const settle = useCallback(async () => {
    const over = latest.current.filter(
      (p) => p.status === 'PENDING' && hasKickedOff(p.dateKey, p.kickoffTime, MATCH_MS)
    );
    for (const matchId of new Set(over.map((p) => p.matchId))) {
      const ofMatch = over.filter((p) => p.matchId === matchId);
      try {
        if (ofMatch[0].leagueSlug === 'nba') {
          const game = await fetchNbaRecord(matchId);
          if (!game) continue;
          for (const p of ofMatch) {
            const status = p.selection.kind === 'nba' ? settleNba(p.selection, game) : null;
            update(p.id, status ? { status, note: undefined } : { note: 'ESPN aún no publica este dato. Si no aparece, márcalo tú.' });
          }
          continue;
        }
        const record = await fetchMatchRecord(ofMatch[0].leagueSlug, matchId);
        if (!record) continue;
        for (const p of ofMatch) {
          const status = p.selection.kind === 'nba' ? null : settlePick(p.selection, record);
          if (status) update(p.id, { status, note: undefined });
          else
            update(p.id, {
              note: record.beyond90
                ? 'Hubo prórroga o penaltis: márcalo tú con el resultado a los 90 minutos.'
                : 'ESPN aún no publica este dato. Si no aparece, márcalo tú.',
            });
        }
      } catch (e) {
        console.error('Pick not settled:', e);
        return; // the source is not answering: try again in the next round
      }
    }
  }, [update]);

  useEffect(() => {
    settle();
    const timer = setInterval(() => document.visibilityState === 'visible' && settle(), CHECK_MS);
    return () => clearInterval(timer);
  }, [settle]);
  useRefresh(settle);

  const add = ({ match, ...pick }: NewPick) =>
    setPicks((prev) => [
      {
        ...pick,
        id: `${match.id}_${Date.now()}_${prev.length}`,
        matchId: match.id,
        leagueSlug: match.leagueSlug || '',
        homeName: match.homeTeam.name,
        awayName: match.awayTeam.name,
        dateKey: match.dateKey || '',
        kickoffTime: match.kickoffTime,
        status: 'PENDING',
      },
      ...prev,
    ]);

  return {
    picks,
    setPicks,
    add,
    remove: (id: string) => setPicks((prev) => prev.filter((p) => p.id !== id)),
    setStatus: (id: string, status: PickStatus) => update(id, { status, note: undefined }),
  };
}

export type PicksStore = ReturnType<typeof usePicks>;
