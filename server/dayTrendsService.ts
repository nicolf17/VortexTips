// History and odds of a match together, and the best market of every upcoming match of a day.
import { kickoffAt } from '../src/utils/dateUtils.ts';
import { bestOfMatch, currentPrice, withGoalLine } from '../src/utils/trends.ts';
import type { DayPicks, MatchTrends } from '../src/types/football.ts';
import type { Lane } from './espnClient.ts';
import { fetchRealMatches } from './espnService.ts';
import { fetchTeamHistory } from './historyService.ts';
import { fetchTrendOdds } from './marketsService.ts';
import { noteClosing, rememberPicks } from './pickHistoryService.ts';
import { createReview } from './reviewService.ts';

export async function loadTrends(
  leagueSlug: string, eventId: string, homeId: string, awayId: string, withOdds: boolean, lane: Lane = 'history'
): Promise<MatchTrends> {
  const [home, away, odds] = await Promise.all([
    fetchTeamHistory(leagueSlug, homeId, awayId, eventId, lane),
    fetchTeamHistory(leagueSlug, awayId, homeId, eventId, lane),
    withOdds
      ? fetchTrendOdds(leagueSlug, eventId, homeId, awayId).catch((err) => {
          if (lane === 'background') throw err; // without its odds a match would look like one without picks
          console.error(`Odds for ${eventId} not loaded:`, String(err));
          return null;
        })
      : null,
  ]);
  return { home, away, odds };
}

const MAX_DAY_TRENDS = 20;
const TOP_LEAGUES = ['UCL', 'COL', 'EPL', 'ESP', 'ITA', 'GER', 'FRA', 'LIB', 'POR', 'BRA', 'ARG', 'LMX'];
type DayMatch = Awaited<ReturnType<typeof fetchRealMatches>>[number];
const reviewDay = createReview('Trends', async (m: DayMatch) => {
  const trends = await loadTrends(m.leagueSlug, m.id, m.homeTeam.id, m.awayTeam.id, true, 'background');
  const best = bestOfMatch(m.id, trends, m.odds, m.homeTeam.name, m.awayTeam.name, m.awayTeam.id);
  const startsAt = kickoffAt(m.dateKey, m.startTime) ?? 0;
  await rememberPicks({
    matchId: m.id, sport: 'football', leagueSlug: m.leagueSlug, league: m.league, homeName: m.homeTeam.name, awayName: m.awayTeam.name, dateKey: m.dateKey,
    startsAt,
  }, best);
  const odds = withGoalLine(trends.odds, m.odds);
  await noteClosing({ matchId: m.id, dateKey: m.dateKey, startsAt }, (s) => (s.kind === 'nba' ? null : currentPrice(s, odds)));
  return best;
});

export async function fetchDayTrends(date: string): Promise<DayPicks> {
  const rank = (code: string) => (TOP_LEAGUES.includes(code) ? TOP_LEAGUES.indexOf(code) : 99);
  const upcoming = (await fetchRealMatches(date)).filter((m) => m.status === 'SCHEDULED');
  const chosen = upcoming
    .filter((m) => m.odds.hasRealOdds)
    .sort((a, b) => rank(a.leagueCode) - rank(b.leagueCode))
    .slice(0, MAX_DAY_TRENDS);
  const { results, isPartial, updatedAt } = await reviewDay(date, chosen);
  const found = results.filter((r) => r !== null);
  return {
    value: found.map((f) => f.value).sort((a, b) => b.ev - a.ev),
    likely: found.flatMap((f) => (f.likely ? [f.likely] : [])).sort((a, b) => b.estimate - a.estimate),
    reviewed: results.length,
    upcoming: upcoming.length,
    isPartial,
    updatedAt,
  };
}
