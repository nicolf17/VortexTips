import { Match, VerifiedMatchDossier } from '../types/football';
import { getLocalizedTeamName } from '../utils/localization';

export interface AnalysisResponse {
  analysis: string;
  isGeneratedByAI: boolean;
  warning?: string;
}

export interface SmartParlayResponse {
  recommendation: string;
  isGeneratedByAI: boolean;
}

export interface RealMatchesApiResponse {
  success: boolean;
  count: number;
  source: string;
  timestamp: string;
  matches: Match[];
}

export async function fetchLiveFootballMatches(dateStr?: string): Promise<Match[]> {
  try {
    const url = dateStr ? `/api/football/real-matches?date=${dateStr}` : '/api/football/real-matches';
    const response = await fetch(url);
    if (!response.ok) throw new Error('Network error');
    const data = await response.json();
    if (data.matches && Array.isArray(data.matches)) {
      return data.matches.map((raw: any): Match => ({
        id: raw.id,
        league: raw.league,
        leagueCode: raw.leagueCode,
        leagueSlug: raw.leagueSlug,
        round: raw.round || '',
        status: raw.status || 'SCHEDULED',
        minute: raw.minute,
        homeScore: raw.homeTeam?.score,
        awayScore: raw.awayTeam?.score,
        kickoffTime: raw.timeDisplay,
        dateKey: raw.dateKey,
        dateFormatted: raw.dateFormatted,
        stadium: raw.stadium || '',
        refereeName: raw.refereeName,
        homeTeam: {
          name: getLocalizedTeamName(raw.homeTeam?.name || 'Local'),
          shortName: raw.homeTeam?.shortName || 'LOC',
          logo: raw.homeTeam?.logo || '',
        },
        awayTeam: {
          name: getLocalizedTeamName(raw.awayTeam?.name || 'Visitante'),
          shortName: raw.awayTeam?.shortName || 'VIS',
          logo: raw.awayTeam?.logo || '',
        },
        odds: raw.odds,
        detailedStats: raw.detailedStats,
        events: raw.events || [],
        rosters: raw.rosters,
      }));
    }
    return [];
  } catch (err) {
    console.error('Error in fetchLiveFootballMatches:', err);
    return [];
  }
}

export async function fetchMatchSummary(leagueSlug: string, eventId: string) {
  try {
    const res = await fetch(
      `/api/football/match-summary?leagueSlug=${encodeURIComponent(leagueSlug)}&eventId=${encodeURIComponent(eventId)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.summary;
  } catch (err) {
    console.error('Error fetching match summary:', err);
    return null;
  }
}

export async function fetchMatchDossier(
  leagueSlug: string,
  eventId: string,
  signal?: AbortSignal
): Promise<VerifiedMatchDossier | null> {
  try {
    const res = await fetch(
      `/api/football/match-dossier?leagueSlug=${encodeURIComponent(leagueSlug)}&eventId=${encodeURIComponent(eventId)}`,
      { signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.dossier ?? null;
  } catch (err) {
    if (!signal?.aborted) console.error('Error fetching match dossier:', err);
    return null;
  }
}

export async function requestMatchAnalysis(
  match: Match,
  queryType: 'general' | 'goals' | 'monte-carlo' | 'value-hunt' = 'general'
): Promise<AnalysisResponse> {
  const response = await fetch('/api/gemini/analyze-match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      match: {
        id: match.id,
        homeTeam: match.homeTeam.name,
        awayTeam: match.awayTeam.name,
        league: match.league,
        status: match.status,
        odds: match.odds,
      },
      queryType,
    }),
  });

  if (!response.ok) {
    throw new Error('Error al conectar con el servidor de análisis');
  }

  return response.json();
}

export async function requestSmartParlay(
  matches: Match[],
  riskLevel: 'conservador' | 'moderado' | 'alto-rendimiento',
  targetOdds: number
): Promise<SmartParlayResponse> {
  const payload = matches.map((m) => ({
    id: m.id,
    homeTeam: m.homeTeam.name,
    awayTeam: m.awayTeam.name,
    league: m.league,
    odds: m.odds,
  }));

  const response = await fetch('/api/gemini/smart-parlay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      matches: payload,
      riskLevel,
      targetOdds,
    }),
  });

  if (!response.ok) {
    throw new Error('Error al generar la combinada');
  }

  return response.json();
}
