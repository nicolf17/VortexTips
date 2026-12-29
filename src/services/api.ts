import type { Dated } from '../utils/useData';
import type { LiveMatch } from '../types/live';
import type { TrackedMatch } from '../utils/alerts';
import type { SyncItems } from '../utils/sync';
import type { Account } from '../utils/useAccount';
import type { NbaAnalysis, NbaDayPicks, NbaGame, NbaGameData, NbaRecord } from '../types/nba';
import {
  BasicMarkets, DayPicks, LeagueReferees, Match, MatchMarkets, MatchPicksResponse, MatchRecord, MatchTrends, RefereeInfo, StandingsGroup,
  TrendCandidate,
} from '../types/football';
import { getLocalizedTeamName } from '../utils/localization';
import { impliedProbabilities } from '../utils/format';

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

/** Address of an answer the CDN shares. A fresh one is shared only by those who ask within the same 10 seconds. */
const shared = (path: string, params: Record<string, string>, isFresh = false) =>
  `${path}?${new URLSearchParams({ ...params, cdn: path.split('/').pop()!, ...(isFresh ? { t: String(Math.floor(Date.now() / 10000)) } : {}) })}`;

/** Only the name is published; averages stay null until a real source is connected. */
export function refereeFromName(name: string | null | undefined): RefereeInfo | undefined {
  if (!name) return undefined;
  return {
    name,
    country: null,
    matchesCount: null,
    yellowAvg: null,
    redTotal: null,
    foulsAvg: null,
    penaltiesAvg: null,
    trendDescription: null,
  };
}

function toMatch(raw: any): Match {
  const odds = raw.odds || {};
  const isLine25 = odds.totalLine === 2.5;
  return {
    id: raw.id,
    league: raw.league,
    leagueCode: raw.leagueCode,
    leagueSlug: raw.leagueSlug,
    round: raw.round || '',
    status: raw.status || 'SCHEDULED',
    minute: raw.minute,
    homeScore: raw.homeTeam?.score,
    awayScore: raw.awayTeam?.score,
    kickoffTime: raw.timeDisplay || '',
    startTime: raw.startTime,
    dateKey: raw.dateKey || '',
    dateFormatted: raw.dateFormatted || '',
    stadium: raw.stadium || null,
    refereeInfo: refereeFromName(raw.refereeName),
    homeTeam: {
      id: raw.homeTeam?.id,
      name: getLocalizedTeamName(raw.homeTeam?.name || 'Local'),
      shortName: raw.homeTeam?.shortName || 'LOC',
      logo: raw.homeTeam?.logo || '',
      color: raw.homeTeam?.color,
      altColor: raw.homeTeam?.altColor,
      stats: { form: raw.homeTeam?.form || [] },
    },
    awayTeam: {
      id: raw.awayTeam?.id,
      name: getLocalizedTeamName(raw.awayTeam?.name || 'Visitante'),
      shortName: raw.awayTeam?.shortName || 'VIS',
      logo: raw.awayTeam?.logo || '',
      color: raw.awayTeam?.color,
      altColor: raw.awayTeam?.altColor,
      stats: { form: raw.awayTeam?.form || [] },
    },
    odds: {
      home: odds.home ?? null,
      draw: odds.draw ?? null,
      away: odds.away ?? null,
      totalLine: odds.totalLine ?? null,
      totalOver: odds.totalOver ?? null,
      totalUnder: odds.totalUnder ?? null,
      over25: isLine25 ? odds.totalOver ?? null : null,
      under25: isLine25 ? odds.totalUnder ?? null : null,
      bttsYes: null,
      bttsNo: null,
      cornersOver85: null,
      provider: odds.provider ?? null,
      hasRealOdds: Boolean(odds.hasRealOdds),
    },
    detailedStats: raw.detailedStats,
    h2h: raw.h2h,
    events: raw.events || [],
    rosters: raw.rosters,
  };
}

/** Matches of several days; leagues that could not be loaded are named, never hidden. */
export async function fetchMatchesOfDays(days: string[]): Promise<{ matches: Match[]; failedLeagues: string[] }> {
  const data = await getJson<{ matches: any[]; failedLeagues: string[] }>(shared('/api/football/matches-of-days', { days: days.join() }));
  return { matches: data.matches.map(toMatch), failedLeagues: data.failedLeagues };
}

/** Failures are thrown: "could not load" must not look like "no matches today". */
export async function fetchDayMatches(dateKey: string, isFresh: boolean): Promise<Dated<Match[]>> {
  const { matches, timestamp } = await getJson<{ matches: any[]; timestamp: string }>(
    shared('/api/football/real-matches', { date: dateKey }, isFresh)
  );
  if (!Array.isArray(matches)) throw new Error('Unexpected response');
  return { data: matches.map(toMatch), at: Date.parse(timestamp) };
}
export const fetchLiveFootballMatches = async (dateKey: string): Promise<Match[]> => (await fetchDayMatches(dateKey, true)).data;

/** Both teams to score and corners for the matches of a day, by match id. */
export async function fetchDayMarkets(dateKey: string): Promise<Record<string, BasicMarkets>> {
  const res = await fetch(shared('/api/football/day-markets', { date: dateKey }));
  if (!res.ok) throw new Error('Day markets not available');
  return (await res.json()).markets || {};
}

export async function fetchMatchMarkets(match: Match): Promise<MatchMarkets | null> {
  const params = new URLSearchParams({
    leagueSlug: match.leagueSlug || '',
    eventId: match.id,
    homeId: match.homeTeam.id || '',
    awayId: match.awayTeam.id || '',
  });
  const res = await fetch(`/api/football/match-markets?${params}`);
  if (!res.ok) throw new Error('Match markets not available');
  return (await res.json()).markets;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'No se pudieron cargar los datos.');
  return res.json();
}

const matchParams = (match: Match) => ({
  leagueSlug: match.leagueSlug || '',
  eventId: match.id,
  homeId: match.homeTeam.id || '',
  awayId: match.awayTeam.id || '',
});

export const fetchMatchTrends = (match: Match): Promise<MatchTrends> =>
  getJson(`/api/football/match-trends?${new URLSearchParams({ ...matchParams(match), odds: match.status === 'SCHEDULED' ? '1' : '0' })}`);

/** Best markets among the main matches of a day. */
export const fetchDayTrends = (dateKey: string): Promise<DayPicks> =>
  getJson(shared('/api/football/day-trends', { date: dateKey }));

export const fetchMatchRecord = async (leagueSlug: string, eventId: string): Promise<MatchRecord | null> =>
  (await getJson<{ record: MatchRecord | null }>(`/api/football/match-record?${new URLSearchParams({ leagueSlug, eventId })}`)).record;

export async function fetchDayGames(dateKey: string, isFresh: boolean): Promise<Dated<NbaGame[]>> {
  const { games, timestamp } = await getJson<{ games: NbaGame[]; timestamp: string }>(shared('/api/nba/games', { date: dateKey }, isFresh));
  return { data: games, at: Date.parse(timestamp) };
}
export const fetchNbaGames = async (dateKey: string): Promise<NbaGame[]> => (await fetchDayGames(dateKey, true)).data;

/** Best market of each upcoming game of a day. */
export const fetchNbaDayPicks = (dateKey: string): Promise<NbaDayPicks> =>
  getJson(shared('/api/nba/day-picks', { date: dateKey }));

export const fetchNbaGameData = (date: string, eventId: string): Promise<NbaGameData> =>
  getJson(`/api/nba/game-data?${new URLSearchParams({ date, eventId })}`);

/** Lineups and players right now. A match that could not be loaded is simply missing from the answer. */
export const fetchLive = async (matches: { id: string; leagueSlug?: string }[]): Promise<LiveMatch[]> =>
  (await getJson<{ matches: LiveMatch[] }>(`/api/live?ids=${matches.map((m) => `${m.leagueSlug}:${m.id}`).join()}`)).matches;

export const fetchNbaRecord = async (eventId: string): Promise<NbaRecord | null> =>
  (await getJson<{ record: NbaRecord | null }>(`/api/nba/record?${new URLSearchParams({ eventId })}`)).record;

export async function requestNbaAnalysis(date: string, eventId: string): Promise<NbaAnalysis> {
  const res = await fetch('/api/gemini/nba-analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date, eventId }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'No se pudo cargar el análisis.');
  return res.json();
}

async function postJson<T>(url: string, body: unknown = {}): Promise<T> {
  // keepalive: a last change is still sent when the app is being closed (browsers allow it up to 64 KB)
  const text = JSON.stringify(body);
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text, keepalive: text.length < 50000 });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'No se pudo completar. Inténtalo de nuevo.');
  return res.json();
}

/** What this installation offers (null when not configured) and who is signed in. */
export const fetchAccount = (): Promise<{ googleClientId: string | null; pushKey: string | null; account: Account | null }> => getJson('/api/account');
export const signInWithGoogle = async (credential: string): Promise<Account> =>
  (await postJson<{ account: Account }>('/api/account/google', { credential })).account;
export const signOutAccount = () => postJson('/api/account/sign-out');
export const deleteAccountData = () => postJson('/api/account/delete-data');
export const syncAccount = async (items: SyncItems): Promise<SyncItems> => (await postJson<{ items: SyncItems }>('/api/account/sync', { items })).items;

export const savePushDevice = (subscription: PushSubscriptionJSON, tracked: TrackedMatch[]) => postJson('/api/push/device', { subscription, tracked });
export const forgetPushDevice = (endpoint: string) => postJson('/api/push/forget', { endpoint });
export const requestPushTest = (endpoint: string) => postJson('/api/push/test', { endpoint });

export const fetchReferees = (leagueSlug: string): Promise<LeagueReferees> =>
  getJson(`/api/football/referees?leagueSlug=${encodeURIComponent(leagueSlug)}`);

export async function requestMatchPicks(match: Match): Promise<MatchPicksResponse> {
  const { totalLine, totalOver, totalUnder } = match.odds;
  const res = await fetch('/api/gemini/match-picks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...matchParams(match),
      homeName: match.homeTeam.name,
      awayName: match.awayTeam.name,
      odds: { totalLine, totalOver, totalUnder },
    }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'No se pudieron cargar los picks.');
  return res.json();
}

export async function fetchStandings(leagueSlug: string): Promise<StandingsGroup[]> {
  const res = await fetch(`/api/football/standings?leagueSlug=${encodeURIComponent(leagueSlug)}`);
  if (!res.ok) throw new Error('Standings not available');
  return (await res.json()).groups;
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
        impliedProbabilities: impliedProbabilities(match.odds),
        homeForm: match.homeTeam.stats.form,
        awayForm: match.awayTeam.stats.form,
        h2h: match.h2h,
        referee: match.refereeInfo?.name,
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
    impliedProbabilities: impliedProbabilities(m.odds),
    homeForm: m.homeTeam.stats.form,
    awayForm: m.awayTeam.stats.form,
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
