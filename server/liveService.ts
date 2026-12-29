// A match with every player's numbers while it is being played, football or NBA.
import type { LiveMatch, LivePlayer, LiveTeam } from '../src/types/live.ts';
import { fetchRawSummary } from './espnService.ts';
import { parseTeam as parseFootballTeam, playerCounts, toNumber } from './historyService.ts';
import { fetchNbaSummary, parseTeam as parseNbaTeam, playerLine } from './nbaService.ts';

export function clockText(status: any, isNba: boolean): string {
  const type = status?.type || {};
  if (type.state === 'post') return type.completed ? 'Finalizado' : 'Suspendido o aplazado';
  if (type.state !== 'in') return '';
  if (/HALFTIME/.test(type.name || '')) return 'Descanso';
  const clock = status.displayClock || '';
  if (!isNba) return clock || 'En vivo';
  if (!status.period) return 'En vivo';
  return `${status.period > 4 ? 'Prórroga' : `Cuarto ${status.period}`} ${clock}`.trim();
}

const footballPlayers = (data: any, teamId: string): LivePlayer[] =>
  ((data.rosters || []).find((r: any) => String(r.team?.id) === teamId)?.roster || [])
    .filter((p: any) => p.athlete?.id)
    .map((p: any): LivePlayer => ({
      id: String(p.athlete.id),
      name: p.athlete.displayName || 'No disponible',
      shortName: p.athlete.shortName || p.athlete.displayName || 'No disponible',
      jersey: p.jersey || '',
      position: p.position?.abbreviation || '',
      starter: Boolean(p.starter),
      state: p.subbedOut ? 'off' : p.starter || p.subbedIn ? 'playing' : 'bench',
      isOnField: Boolean(p.starter || p.subbedIn) && !p.subbedOut && !toNumber(p.stats?.find((s: any) => s.name === 'redCards')?.value),
      subMinute: (p.plays || []).find((x: any) => x.substitution)?.clock?.displayValue || null,
      stats: { ...playerCounts(p), saves: toNumber(p.stats?.find((s: any) => s.name === 'saves')?.value) },
    }));

const nbaPlayers = (data: any, teamId: string): LivePlayer[] => {
  const table = (data.boxscore?.players || []).find((p: any) => String(p.team?.id) === teamId)?.statistics?.[0];
  return (table?.athletes || [])
    .filter((a: any) => a.athlete?.id)
    .map((a: any): LivePlayer => {
      const { minutes, fouls, stats } = playerLine(a, table.keys || []);
      return {
        id: String(a.athlete.id),
        name: a.athlete.displayName || 'No disponible',
        shortName: a.athlete.shortName || a.athlete.displayName || 'No disponible',
        jersey: a.athlete.jersey || '',
        position: a.athlete.position?.abbreviation || '',
        starter: Boolean(a.starter),
        state: minutes || stats.points ? 'playing' : 'bench',
        isOnField: Boolean(a.active),
        subMinute: null,
        stats: { ...stats, minutes, fouls },
      };
    });
};

/** null when ESPN has nothing about the match. */
export async function fetchLiveMatch(leagueSlug: string, eventId: string): Promise<LiveMatch | null> {
  const isNba = leagueSlug === 'nba';
  const data = await (isNba ? fetchNbaSummary(eventId) : fetchRawSummary(leagueSlug, eventId));
  const comp = data?.header?.competitions?.[0];
  if (!comp) return null;
  const type = comp.status?.type || {};
  const state: LiveMatch['state'] = type.state === 'in' || type.state === 'post' ? type.state : 'pre';
  const team = (side: 'home' | 'away'): LiveTeam | null => {
    const parsed = (isNba ? parseNbaTeam : parseFootballTeam)(data, side);
    if (!parsed) return null;
    const players = isNba ? nbaPlayers(data, parsed.id) : footballPlayers(data, parsed.id);
    // In the NBA there are always five: any other number means ESPN is halfway through a change
    const isKnown = state === 'in' && (!isNba || players.filter((p) => p.isOnField).length === 5);
    const score = state === 'pre' ? null : toNumber(comp.competitors.find((c: any) => c.homeAway === side)?.score);
    return {
      id: parsed.id,
      name: parsed.name,
      formation: (data.rosters || []).find((r: any) => String(r.team?.id) === parsed.id)?.formation || null,
      score,
      stats: { ...parsed.stats },
      players: isKnown ? players : players.map((p) => ({ ...p, isOnField: false })),
    };
  };
  const [home, away] = [team('home'), team('away')];
  if (!home || !away) return null;
  const needed = isNba ? 5 : 11;
  const period = Number(comp.status?.period) || 0;
  return {
    id: eventId,
    leagueSlug,
    startsAt: comp.date,
    state,
    isCompleted: Boolean(type.completed),
    clock: clockText(comp.status, isNba),
    period,
    beyond90: !isNba && (period > 2 || /AET|PEN|EXTRA|OVERTIME/i.test(`${type.name} ${type.detail}`)),
    hasLineup: [home, away].every((t) => t.players.filter((p) => p.starter).length >= needed),
    home,
    away,
  };
}
