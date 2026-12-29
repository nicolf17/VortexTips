// What the live data says about players and saved picks. Nothing here is estimated.
import type { MatchRecord, SavedPick } from '../types/football';
import type { LiveMatch, LivePlayer } from '../types/live';
import type { NbaRecord } from '../types/nba';
import { nbaPickValue } from './nba';
import { pickValue } from './trends';

export interface PickProgress {
  value: number | null;
  line: number;
  side: 'over' | 'under';
  /** waiting: not started. won / lost: already decided by the current numbers. */
  status: 'waiting' | 'running' | 'won' | 'lost';
}

export const findPlayer = (m: LiveMatch, playerId: string): LivePlayer | undefined =>
  [...m.home.players, ...m.away.players].find((p) => p.id === playerId);

export const playerIdOf = (s: SavedPick['selection']): string | null => ('playerId' in s ? s.playerId : null);

export function progressOf(s: SavedPick['selection'], m: LiveMatch): PickProgress {
  const played = (side: 'home' | 'away') => ({ ...m[side], players: m[side].players.filter((p) => p.state !== 'bench') });
  const [home, away] = [played('home'), played('away')];
  const figure =
    s.kind === 'nba'
      ? nbaPickValue(s, home as unknown as NbaRecord['home'], away as unknown as NbaRecord['away'])
      : pickValue(s, home as unknown as MatchRecord['home'], away as unknown as MatchRecord['away']);
  // Still on the bench: it has not done anything yet
  const { value, line, side } = figure ?? { value: null, line: 'line' in s ? s.line : 0.5, side: 'side' in s && s.side === 'under' ? 'under' as const : 'over' as const };
  if (m.state === 'pre') return { value: null, line, side, status: 'waiting' };
  // A lead can be lost, but a count only goes up
  const isCount = !(s.kind === 'nba' && (s.market === 'winner' || s.market === 'handicap'));
  const isDecided = isCount && !m.beyond90 && value !== null && value > line;
  return { value, line, side, status: isDecided ? (side === 'over' ? 'won' : 'lost') : 'running' };
}

/** Where a player stands in the published lineup. */
export function lineupText(m: LiveMatch, playerId: string): string | null {
  if (!m.hasLineup) return null;
  const p = findPlayer(m, playerId);
  if (!p) return 'no está convocado';
  if (p.state === 'off') return `salió${p.subMinute ? ` al ${p.subMinute}` : ''}`;
  if (p.starter) return 'titular';
  if (p.state === 'playing') return p.subMinute ? `entró al ${p.subMinute}` : 'suplente, ya jugó';
  return m.state === 'post' ? 'no jugó' : 'suplente';
}

const POSITIONS = ['Portero', 'Defensa', 'Medio', 'Delantero'];
/** Football positions in four groups: "CD-L" -> 1. -1 when it is not published. */
export function positionGroup(abbr: string): number {
  if (!abbr || abbr === 'SUB') return -1;
  if (/^G/.test(abbr)) return 0;
  if (/M/.test(abbr)) return 2;
  if (/B|D|^SW/.test(abbr)) return 1;
  return 3;
}
const NBA_POSITIONS: Record<string, string> = { G: 'Base / escolta', F: 'Alero', C: 'Pívot', PG: 'Base', SG: 'Escolta', SF: 'Alero', PF: 'Ala-pívot' };
export const positionName = (abbr: string, isNba: boolean): string => (isNba ? NBA_POSITIONS[abbr] : POSITIONS[positionGroup(abbr)]) || '';

export interface StatColumn {
  id: string;
  short: string;
  label: string;
}
export const FOOTBALL_COLUMNS: StatColumn[] = [
  { id: 'shots', short: 'Rem', label: 'Remates' },
  { id: 'shotsOnTarget', short: 'Pta', label: 'Remates a puerta' },
  { id: 'goals', short: 'Gol', label: 'Goles' },
  { id: 'assists', short: 'Ast', label: 'Asistencias' },
  { id: 'fouls', short: 'Fal', label: 'Faltas cometidas' },
  { id: 'foulsSuffered', short: 'Rec', label: 'Faltas recibidas' },
  { id: 'cards', short: 'Tar', label: 'Tarjetas' },
];
export const NBA_COLUMNS: StatColumn[] = [
  { id: 'minutes', short: 'Min', label: 'Minutos' },
  { id: 'points', short: 'Pts', label: 'Puntos' },
  { id: 'rebounds', short: 'Reb', label: 'Rebotes' },
  { id: 'assists', short: 'Ast', label: 'Asistencias' },
  { id: 'threes', short: '3P', label: 'Triples' },
  { id: 'steals', short: 'Rob', label: 'Robos' },
  { id: 'blocks', short: 'Tap', label: 'Tapones' },
  { id: 'fouls', short: 'Fal', label: 'Faltas' },
];
export const columnsOf = (leagueSlug: string): StatColumn[] => (leagueSlug === 'nba' ? NBA_COLUMNS : FOOTBALL_COLUMNS);
