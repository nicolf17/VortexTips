// Shared by the page and the server: which matches to look at, and what is worth telling about them.
import type { SavedPick } from '../types/football';
import type { LiveMatch } from '../types/live';
import { kickoffAt } from './dateUtils';
import { lineupText, playerIdOf, progressOf } from './live';

const HOUR = 3600 * 1000;
/** Lineups come out about an hour before; from here on they are looked for. */
export const LINEUP_WINDOW_MS = 90 * 60 * 1000;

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

export const startOf = (m: Pick<FollowedMatch, 'dateKey' | 'kickoffTime'>) => kickoffAt(m.dateKey, m.kickoffTime);

export function buildTracked(followed: FollowedMatch[], picks: SavedPick[]): TrackedMatch[] {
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
}

/** From the lineups until the end. `hoursAfter`: how long after the kickoff it is still worth asking. */
export function isInWindow(m: TrackedMatch, hoursAfter = 6): boolean {
  const start = startOf(m);
  if (start === null) return false;
  const elapsed = Date.now() - start;
  return elapsed > -LINEUP_WINDOW_MS && elapsed < hoursAfter * HOUR;
}

/** The same market saved twice, for example on two devices, is one alert. */
export const marketKey = (p: SavedPick) => `${p.matchId}_${Object.values(p.selection).join('_')}`;

export function alertsOf(m: TrackedMatch, live: LiveMatch): Alert[] {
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
    const picks = [...new Map(m.picks.map((p) => [marketKey(p), p])).values()];
    const gone = new Map<string, string[]>();
    for (const p of picks) {
      const { status, value } = progressOf(p.selection, live);
      const playerId = playerIdOf(p.selection);
      if (status === 'won' || status === 'lost') {
        found.push({
          key: `${status}_${marketKey(p)}`,
          title: status === 'won' ? 'Tu pick ya se cumplió' : 'Tu pick ya no se cumple',
          body: `${p.label}${p.selection.kind === 'btts' ? '' : ` (lleva ${value})`}\n${teams}, ${live.clock}`,
          match: m,
        });
      } else if (playerId && lineupText(live, playerId)?.startsWith('salió')) {
        gone.set(playerId, [...(gone.get(playerId) || []), `${p.label} (lleva ${value ?? 0})`]);
      }
    }
    // One per player, however many picks they have
    for (const [playerId, lines] of gone) {
      found.push({ key: `off_${m.id}_${playerId}`, title: 'Tu jugador salió del partido', body: [...lines, `${teams}, ${live.clock}`].join('\n'), match: m });
    }
  }
  return found;
}
