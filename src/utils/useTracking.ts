import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SavedPick } from '../types/football';
import type { LiveMatch } from '../types/live';
import { fetchLive } from '../services/api';
import { formatColombia12h, kickoffAt } from './dateUtils';
import { lineupText, playerIdOf, progressOf } from './live';
import { LINEUP_WINDOW_MS, LIVE_MS } from './useLiveMatch';
import type { PickMatch } from './usePicks';

const STORAGE_KEY = 'vortextips_followed';
const SENT_KEY = 'vortextips_alerts_sent';
const HOUR = 3600 * 1000;
const KEEP_MS = 60 * 24 * HOUR;

export interface FollowedPlayer {
  id: string;
  name: string;
}
export interface FollowedMatch {
  id: string;
  leagueSlug: string;
  dateKey: string;
  kickoffTime: string;
  homeName: string;
  awayName: string;
  players: FollowedPlayer[];
}
/** A match being followed, by hand or because it has a pending pick. */
export type TrackedMatch = FollowedMatch & { isFollowed: boolean; picks: SavedPick[] };

export interface Alert {
  key: string;
  title: string;
  body: string;
  match: TrackedMatch;
}

const read = <T,>(key: string): T[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Not saved in this browser:', e);
  }
};

export const startOf = (m: Pick<FollowedMatch, 'dateKey' | 'kickoffTime'>) => kickoffAt(m.dateKey, m.kickoffTime);

/** From the lineups until the end; a match that ended earlier today is asked for once. */
function needsData(m: TrackedMatch, live: LiveMatch | undefined): boolean {
  const start = startOf(m);
  if (start === null || live?.state === 'post') return false;
  const elapsed = Date.now() - start;
  return elapsed > -LINEUP_WINDOW_MS && elapsed < (live ? 6 : 24) * HOUR;
}

function alertsOf(m: TrackedMatch, live: LiveMatch): Alert[] {
  const teams = `${m.homeName} vs ${m.awayName}`;
  const found: Alert[] = [];
  // ESPN may not name the NBA starters until the game is under way
  if (live.hasLineup && (live.state === 'pre' || (live.leagueSlug === 'nba' && live.state === 'in' && live.period <= 1))) {
    const players = new Map(m.players.map((p) => [p.id, p.name]));
    for (const { selection: s } of m.picks) if ('playerId' in s) players.set(s.playerId, s.playerName);
    const lines = [...players].map(([id, name]) => `${name}: ${lineupText(live, id)}`);
    found.push({
      key: `lineup_${m.id}`,
      title: live.leagueSlug === 'nba' ? 'Quintetos publicados' : 'Alineaciones publicadas',
      body: [teams, ...lines].join('\n'),
      match: m,
    });
  }
  if (live.state === 'in') {
    for (const p of m.picks) {
      const { status, value } = progressOf(p.selection, live);
      const playerId = playerIdOf(p.selection);
      if (status === 'won' || status === 'lost') {
        found.push({
          key: `${status}_${p.id}`,
          title: status === 'won' ? 'Tu pick ya se cumplió' : 'Tu pick ya no se cumple',
          body: `${p.label}${p.selection.kind === 'btts' ? '' : ` (lleva ${value})`}\n${teams}, ${live.clock}`,
          match: m,
        });
      } else if (playerId && lineupText(live, playerId)?.startsWith('salió')) {
        found.push({ key: `off_${p.id}`, title: 'Tu jugador salió del partido', body: `${p.label} (lleva ${value ?? 0})\n${teams}, ${live.clock}`, match: m });
      }
    }
  }
  return found;
}

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported';
const currentPermission = (): Permission =>
  typeof Notification === 'undefined' || !window.isSecureContext ? 'unsupported' : Notification.permission;

function showSystemAlert(a: Pick<Alert, 'key' | 'title' | 'body'>, onClick?: () => void): boolean {
  if (currentPermission() !== 'granted') return false;
  try {
    const n = new Notification(a.title, { body: a.body, tag: a.key });
    n.onclick = () => {
      window.focus();
      n.close();
      onClick?.();
    };
    return true;
  } catch (e) {
    console.error('System notification not shown:', e); // Chrome on Android refuses them from a page
    return false;
  }
}

/** Followed matches and players, their live data, and the alerts they raise while the app is open. */
export function useTrackingState(picks: SavedPick[], onOpen: (m: TrackedMatch) => void) {
  const [followed, setFollowed] = useState<FollowedMatch[]>(() =>
    read<FollowedMatch>(STORAGE_KEY).filter((m) => Date.now() - (startOf(m) ?? 0) < KEEP_MS)
  );
  const [live, setLive] = useState<Record<string, LiveMatch>>({});
  const [toasts, setToasts] = useState<Alert[]>([]);
  const [permission, setPermission] = useState<Permission>(currentPermission);
  const sent = useRef(new Set(read<string>(SENT_KEY)));

  useEffect(() => write(STORAGE_KEY, followed), [followed]);

  const tracked = useMemo<TrackedMatch[]>(() => {
    const byId = new Map<string, TrackedMatch>(followed.map((m) => [m.id, { ...m, isFollowed: true, picks: [] }]));
    for (const p of picks) {
      if (p.status !== 'PENDING') continue;
      const match = byId.get(p.matchId) || {
        id: p.matchId, leagueSlug: p.leagueSlug, dateKey: p.dateKey, kickoffTime: p.kickoffTime,
        homeName: p.homeName, awayName: p.awayName, players: [], isFollowed: false, picks: [],
      };
      match.picks.push(p);
      byId.set(p.matchId, match);
    }
    return [...byId.values()].filter((m) => m.leagueSlug).sort((a, b) => (startOf(a) ?? 0) - (startOf(b) ?? 0));
  }, [followed, picks]);

  const latest = useRef({ tracked, live, onOpen });
  latest.current = { tracked, live, onOpen };

  // It keeps going with the tab in the background: that is when an alert is useful
  const isLoading = useRef(false);
  const refresh = async () => {
    const due = latest.current.tracked.filter((m) => needsData(m, latest.current.live[m.id])).slice(0, 30);
    if (due.length === 0 || isLoading.current) return;
    isLoading.current = true;
    try {
      const matches = await fetchLive(due);
      setLive((prev) => ({ ...prev, ...Object.fromEntries(matches.map((m) => [m.id, m])) }));
    } catch (e) {
      console.error('Followed matches not refreshed:', e);
    } finally {
      isLoading.current = false;
    }
  };
  const ids = tracked.map((m) => m.id).join();
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, LIVE_MS);
    return () => clearInterval(timer);
  }, [ids]);

  useEffect(() => {
    const fresh = tracked.flatMap((m) => (live[m.id] ? alertsOf(m, live[m.id]) : [])).filter((a) => !sent.current.has(a.key));
    if (fresh.length === 0) return;
    for (const a of fresh) {
      sent.current.add(a.key);
      if (!document.hasFocus()) showSystemAlert(a, () => latest.current.onOpen(a.match));
    }
    write(SENT_KEY, [...sent.current].slice(-300));
    setToasts((prev) => [...prev, ...fresh].slice(-4));
  }, [live, tracked]);

  const askPermission = async () => {
    if (currentPermission() !== 'default') return setPermission(currentPermission());
    try {
      await Notification.requestPermission();
    } catch (e) {
      console.error('Notification permission not requested:', e);
    }
    setPermission(currentPermission());
  };

  const toFollowed = (m: PickMatch, players: FollowedPlayer[] = []): FollowedMatch => ({
    id: m.id, leagueSlug: m.leagueSlug || '', dateKey: m.dateKey || '', kickoffTime: formatColombia12h(m.startTime || m.kickoffTime),
    homeName: m.homeTeam.name, awayName: m.awayTeam.name, players,
  });

  return {
    tracked,
    live,
    toasts,
    permission,
    askPermission,
    testAlert: () => showSystemAlert({ key: `test_${Date.now()}`, title: 'Los avisos funcionan', body: 'Así te llegarán las alineaciones y tus picks.' }),
    dismiss: (key: string) => setToasts((prev) => prev.filter((a) => a.key !== key)),
    isFollowed: (id: string) => followed.some((m) => m.id === id),
    isPlayerFollowed: (matchId: string, playerId: string) => Boolean(followed.find((m) => m.id === matchId)?.players.some((p) => p.id === playerId)),
    unfollow: (id: string) => setFollowed((prev) => prev.filter((m) => m.id !== id)),
    toggleMatch: (m: PickMatch) => {
      if (!followed.some((f) => f.id === m.id)) askPermission();
      setFollowed((prev) => (prev.some((f) => f.id === m.id) ? prev.filter((f) => f.id !== m.id) : [...prev, toFollowed(m)]));
    },
    /** Followed quietly, without asking for permission. */
    addMatches: (matches: PickMatch[]) =>
      setFollowed((prev) => [...prev, ...matches.filter((m) => !prev.some((f) => f.id === m.id)).map((m) => toFollowed(m))]),
    /** Following a player also follows the match. */
    togglePlayer: (m: PickMatch, player: FollowedPlayer) =>
      setFollowed((prev) => {
        const known = prev.find((f) => f.id === m.id);
        if (!known) return [...prev, toFollowed(m, [player])];
        const players = known.players.some((p) => p.id === player.id) ? known.players.filter((p) => p.id !== player.id) : [...known.players, player];
        return prev.map((f) => (f.id === m.id ? { ...f, players } : f));
      }),
  };
}

export type Tracking = ReturnType<typeof useTrackingState>;
export const TrackingContext = createContext<Tracking | null>(null);
export const useTracking = (): Tracking => {
  const tracking = useContext(TrackingContext);
  if (!tracking) throw new Error('TrackingContext is missing');
  return tracking;
};
