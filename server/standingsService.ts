import type { StandingsGroup } from '../src/types/football.ts';
import { espnJson } from './espnClient.ts';
import { translateTeamName } from './espnService.ts';

const cache = new Map<string, { data: StandingsGroup[]; timestamp: number }>();

/** League tables published by ESPN; empty when the competition has none (friendlies, some cups). */
export async function fetchStandings(leagueSlug: string): Promise<StandingsGroup[]> {
  const cached = cache.get(leagueSlug);
  if (cached && Date.now() - cached.timestamp < 300000) return cached.data;

  const body = (await espnJson(`https://site.web.api.espn.com/apis/v2/sports/soccer/${leagueSlug}/standings`)) || {};

  const data: StandingsGroup[] = (body.children || [])
    .map((group: any) => ({
      name: String(group.name || '')
        .replace('Semifinals', 'Semifinales')
        .replace('League Phase', 'Fase de liga')
        .replace(/\bGroup\b/, 'Grupo'),
      rows: (group.standings?.entries || [])
        .map((entry: any) => {
          const stat = (name: string): number | null => {
            const value = entry.stats?.find((s: any) => s.name === name)?.value;
            return typeof value === 'number' ? value : null;
          };
          return {
            team: translateTeamName(entry.team?.displayName || 'No disponible'),
            rank: stat('rank'),
            played: stat('gamesPlayed'),
            wins: stat('wins'),
            draws: stat('ties'),
            losses: stat('losses'),
            goalsFor: stat('pointsFor'),
            goalsAgainst: stat('pointsAgainst'),
            points: stat('points'),
          };
        })
        .sort((a: any, b: any) => (a.rank ?? 999) - (b.rank ?? 999)),
    }))
    .filter((group: StandingsGroup) => group.rows.length > 0);

  cache.set(leagueSlug, { data, timestamp: Date.now() });
  return data;
}
