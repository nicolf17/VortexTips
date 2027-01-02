// NBA games, odds and history from ESPN's undocumented feeds, reduced to what the app shows.
import { clockText } from './liveService.ts';
import type {
  NbaCounts, NbaDayPicks, NbaGame, NbaGameData, NbaGameOdds, NbaHistoryGame, NbaInjury, NbaMetric, NbaPlayerGame, NbaPlayerLine, NbaRecord,
  NbaRecordTeam, NbaTeam, NbaTeamLine,
} from '../src/types/nba.ts';
import { espnFresh, espnJson, type Lane } from './espnClient.ts';
import { bestOfGame, currentNbaPrice, NBA_SAMPLE } from '../src/utils/nba.ts';
import { toNumber } from './historyService.ts';
import { createRecords } from './recordStore.ts';
import { readShared, writeShared } from './sharedCache.ts';
import { noteClosing, rememberPicks } from './pickHistoryService.ts';
import { createReview } from './reviewService.ts';
import { fetchProps, isCoherent, ofType, teamIdOf } from './marketsService.ts';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const RECENT_GAMES = 15;
const H2H_GAMES = 6;
const GAMES_CACHE_MS = 12 * 1000;
const DETAIL_CACHE_MS = 10 * 60 * 1000;
const LIST_CACHE_MS = 2 * 3600 * 1000;

const records = createRecords<NbaRecord>('nba-v2', 3000);

/** Answers kept for a while; a failed one is forgotten so the next request tries again. */
const answers = new Map<string, { data: Promise<any>; timestamp: number }>();
function cached<T>(key: string, maxAge: number, load: () => Promise<T>): Promise<T> {
  const known = answers.get(key);
  if (known && Date.now() - known.timestamp < maxAge) return known.data;
  for (const [k, v] of answers) if (Date.now() - v.timestamp > LIST_CACHE_MS) answers.delete(k);
  const data = load();
  answers.set(key, { data, timestamp: Date.now() });
  data.catch(() => answers.delete(key));
  return data;
}

const logoOf = (abbr: string) => `https://a.espncdn.com/i/teamlogos/nba/500/${abbr.toLowerCase()}.png`;

/** "-405" -> 1.25, "+319" -> 4.19, "EVEN" -> 2. */
function toDecimal(american: unknown): number | null {
  const text = String(american ?? '').trim();
  const n = /^even$/i.test(text) ? 100 : Number(text);
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return Math.round((n > 0 ? 1 + n / 100 : 1 + 100 / -n) * 100) / 100;
}

function parseOdds(o: any): NbaGameOdds {
  const price = (market: any, side: string) => toDecimal(market?.[side]?.close?.odds);
  const lineOf = (market: any, side: string) => toNumber(String(market?.[side]?.close?.line ?? '').replace(/^[ou]/i, ''));
  const [home, away] = [price(o?.moneyline, 'home'), price(o?.moneyline, 'away')];
  const [over, under, line] = [price(o?.total, 'over'), price(o?.total, 'under'), lineOf(o?.total, 'over')];
  const [sh, sa, spread] = [price(o?.pointSpread, 'home'), price(o?.pointSpread, 'away'), lineOf(o?.pointSpread, 'home')];
  const hasWinner = isCoherent(home, away);
  return {
    provider: o?.provider?.name || null,
    home: hasWinner ? home : null,
    away: hasWinner ? away : null,
    total: line && isCoherent(over, under) ? { line, over: over!, under: under! } : null,
    spread: spread !== null && isCoherent(sh, sa) ? { line: spread, home: sh!, away: sa! } : null,
  };
}

function parseGame(e: any): NbaGame | null {
  const comp = e.competitions?.[0];
  const type = e.status?.type;
  const team = (side: 'home' | 'away'): NbaTeam | null => {
    const c = comp?.competitors?.find((x: any) => x.homeAway === side);
    if (!c?.team?.id) return null;
    const record = (name: string) => c.records?.find((r: any) => r.type === name || r.name === name)?.summary || null;
    return {
      id: String(c.team.id),
      name: c.team.name || c.team.shortDisplayName || c.team.displayName,
      fullName: c.team.displayName,
      logo: c.team.logo || logoOf(c.team.abbreviation || ''),
      color: c.team.color || null,
      altColor: c.team.alternateColor || null,
      score: type?.state === 'pre' ? null : toNumber(c.score),
      record: record('total'),
      venueRecord: record(side === 'home' ? 'home' : 'road'),
    };
  };
  const [home, away] = [team('home'), team('away')];
  if (!home || !away) return null;
  const start = new Date(e.date);
  return {
    id: String(e.id),
    startsAt: e.date,
    dateKey: start.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }),
    kickoffTime: start.toLocaleTimeString('en-US', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' '),
    status: type?.state === 'in' ? 'LIVE' : type?.state === 'pre' ? 'SCHEDULED' : type?.completed ? 'FINISHED' : 'POSTPONED',
    detail: type?.state === 'in' ? clockText(e.status || comp.status, true) : type?.shortDetail || '',
    venue: comp.venue?.fullName || null,
    home,
    away,
    odds: parseOdds(comp.odds?.[0]),
  };
}

export const fetchNbaGames = (date: string): Promise<NbaGame[]> =>
  cached(`games_${date}`, GAMES_CACHE_MS, async () => {
    const data = await espnJson(`${SITE}/scoreboard?dates=${date.replace(/-/g, '')}`);
    return (data?.events || []).map(parseGame).filter((g: NbaGame | null): g is NbaGame => g !== null);
  });

// ---- History ----
const made = (text: unknown) => toNumber(String(text ?? '').split('-')[0]); // "9-35" -> 9
const tried = (text: unknown) => toNumber(String(text ?? '').split('-')[1]); // "9-35" -> 35

/** What an NBA player has done in a game, from their row in the box score. */
export function playerLine(a: any, keys: string[]): { minutes: number | null; fouls: number | null; stats: NbaCounts } {
  const s = (key: string) => a.stats?.[keys.indexOf(key)];
  return {
    minutes: toNumber(s('minutes')),
    fouls: toNumber(s('fouls')),
    stats: {
      points: toNumber(s('points')),
      rebounds: toNumber(s('rebounds')),
      assists: toNumber(s('assists')),
      threes: made(s('threePointFieldGoalsMade-threePointFieldGoalsAttempted')),
      steals: toNumber(s('steals')),
      blocks: toNumber(s('blocks')),
      turnovers: toNumber(s('turnovers')),
      shotsTried: tried(s('fieldGoalsMade-fieldGoalsAttempted')),
      threesTried: tried(s('threePointFieldGoalsMade-threePointFieldGoalsAttempted')),
      freeThrowsTried: tried(s('freeThrowsMade-freeThrowsAttempted')),
    },
  };
}

export const fetchNbaSummary = (eventId: string): Promise<any | null> => espnFresh(`${SITE}/summary?event=${eventId}`);

export function parseTeam(data: any, side: 'home' | 'away'): (NbaRecordTeam & { abbr: string }) | null {
  const comp = data.header?.competitions?.[0]?.competitors?.find((c: any) => c.homeAway === side);
  if (!comp) return null;
  const id = String(comp.team?.id || comp.id);
  const box = (data.boxscore?.teams || []).find((t: any) => String(t.team?.id) === id);
  const stat = (name: string) => box?.statistics?.find((s: any) => s.name === name)?.displayValue;
  const table = (data.boxscore?.players || []).find((p: any) => String(p.team?.id) === id)?.statistics?.[0];
  const players: NbaPlayerGame[] = (table?.athletes || [])
    .filter((a: any) => a.athlete?.id && !a.didNotPlay && a.stats?.length)
    .map((a: any) => {
      const { minutes, stats } = playerLine(a, table.keys);
      return { id: String(a.athlete.id), name: a.athlete.displayName || 'No disponible', starter: Boolean(a.starter), minutes, stats };
    })
    .filter((p: NbaPlayerGame) => p.minutes !== 0 || p.stats.points);
  const stats: NbaCounts = {
    points: toNumber(comp.score),
    rebounds: toNumber(stat('totalRebounds')),
    assists: toNumber(stat('assists')),
    threes: made(stat('threePointFieldGoalsMade-threePointFieldGoalsAttempted')),
    steals: toNumber(stat('steals')),
    blocks: toNumber(stat('blocks')),
    turnovers: toNumber(stat('totalTurnovers') ?? stat('turnovers')),
    shotsTried: tried(stat('fieldGoalsMade-fieldGoalsAttempted')),
    threesTried: tried(stat('threePointFieldGoalsMade-threePointFieldGoalsAttempted')),
    freeThrowsTried: tried(stat('freeThrowsMade-freeThrowsAttempted')),
  };
  return { id, name: comp.team?.name || comp.team?.displayName || 'No disponible', abbr: comp.team?.abbreviation || '', stats, players };
}

const inFlight = new Map<string, Promise<NbaRecord | null>>();

/** null when the game is not over or ESPN has no summary of it. */
export function fetchNbaRecord(eventId: string, lane: Lane = 'history'): Promise<NbaRecord | null> {
  const known = records.get(eventId);
  if (known) return Promise.resolve(known);
  const pending = inFlight.get(eventId);
  if (pending) return pending;
  const request = (async () => {
    const data = await espnJson(`${SITE}/summary?event=${eventId}`, lane);
    const comp = data?.header?.competitions?.[0];
    if (comp?.status?.type?.state !== 'post' || !comp.status.type.completed) return null;
    const [home, away] = [parseTeam(data, 'home'), parseTeam(data, 'away')];
    if (!home || !away) return null;
    const record: NbaRecord = { id: eventId, date: comp.date, overtime: /OT/.test(comp.status.type.detail || ''), home, away };
    // Just finished: ESPN may still correct the box score, so it is asked again next time
    if (Date.now() - Date.parse(record.date) > 6 * 3600 * 1000 && home.players.length && away.players.length) {
      records.set(record);
    }
    return record;
  })().finally(() => inFlight.delete(eventId));
  inFlight.set(eventId, request);
  return request;
}

interface Listed {
  id: string;
  date: string;
  opponentId: string;
  opponentLogo: string;
}

/** Finished games of this season and the last one, newest first. Preseason is left out. */
const listGames = (teamId: string, lane: Lane): Promise<Listed[]> =>
  cached(`list_${teamId}`, LIST_CACHE_MS, async () => {
    const saved = await readShared<{ games: Listed[]; at: number }>(`list:nba_${teamId}`);
    if (saved) {
      const answer = answers.get(`list_${teamId}`);
      if (answer) answer.timestamp = saved.at; // it was already this old
      return saved.games;
    }
    const now = new Date();
    const season = now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
    const isPlayoffs = now.getMonth() >= 3 && now.getMonth() <= 5;
    const wanted = [[season, 2], ...(isPlayoffs ? [[season, 3]] : []), [season - 1, 2]];
    const loaded = await Promise.all(
      wanted.map(([year, type]) => espnJson(`${SITE}/teams/${teamId}/schedule?season=${year}&seasontype=${type}`, lane))
    );
    const games = new Map<string, Listed>();
    for (const e of loaded.flatMap((s) => s?.events || [])) {
      const comp = e.competitions?.[0];
      if (comp?.status?.type?.state !== 'post' || !comp.status.type.completed) continue;
      const rival = comp.competitors?.find((c: any) => String(c.team?.id || c.id) !== teamId);
      games.set(String(e.id), {
        id: String(e.id), date: e.date, opponentId: String(rival?.team?.id || ''),
        opponentLogo: rival?.team?.logos?.[0]?.href || logoOf(rival?.team?.abbreviation || ''),
      });
    }
    const list = [...games.values()].sort((a, b) => b.date.localeCompare(a.date));
    await writeShared(`list:nba_${teamId}`, { games: list, at: Date.now() }, LIST_CACHE_MS / 1000);
    return list;
  });

/** It fails as a whole if a game cannot be loaded: a sample with holes would give misleading percentages. */
async function fetchHistory(teamId: string, rivalId: string, startsAt: string, lane: Lane): Promise<NbaHistoryGame[]> {
  const earlier = (await listGames(teamId, lane)).filter((g) => g.date < startsAt);
  // The review of the day only needs the sample it counts
  const isReview = lane === 'background';
  const latest = earlier.slice(0, isReview ? NBA_SAMPLE : RECENT_GAMES);
  const older = isReview ? [] : earlier.slice(RECENT_GAMES).filter((g) => g.opponentId === rivalId).slice(0, H2H_GAMES);
  await records.preload([...latest, ...older].map((g) => g.id));
  const games = await Promise.all(
    [...latest, ...older].map(async (g, i): Promise<NbaHistoryGame | null> => {
      const record = await fetchNbaRecord(g.id, lane);
      if (!record) return null;
      const isHome = record.home.id === teamId;
      const [own, rival] = isHome ? [record.home, record.away] : [record.away, record.home];
      return {
        id: g.id, date: record.date, isHome, opponentId: rival.id, opponent: rival.name, opponentLogo: g.opponentLogo,
        overtime: record.overtime, own: own.stats, against: rival.stats, players: own.players, h2hOnly: i >= latest.length,
      };
    })
  );
  return games.filter((g): g is NbaHistoryGame => g !== null);
}

// ---- Markets ----
const TWO_SIDED: Record<string, NbaMetric> = {
  'Total Points': 'points', 'Total Rebounds': 'rebounds', 'Total Assists': 'assists', 'Total 3-Point Field Goals': 'threes',
  'Total Steals': 'steals', 'Total Blocks': 'blocks', 'Total Points, Rebounds, and Assists': 'pra', 'Total Points and Rebounds': 'pr',
  'Total Points and Assists': 'pa', 'Total Assists and Rebounds': 'ra', 'Total Steals and Blocks': 'sb',
};
const AT_LEAST: Record<string, NbaMetric> = {
  'Points Milestones': 'points', 'Rebounds Milestones': 'rebounds', 'Assists Milestones': 'assists',
  '3-Point Field Goals Milestones': 'threes', 'Steals Milestones': 'steals', 'Blocks Milestones': 'blocks',
  'Points + Assists + Rebounds Milestones': 'pra', 'Points + Assists Milestones': 'pa', 'Points + Rebounds Milestones': 'pr',
  'Assists + Rebounds Milestones': 'ra',
};
const priceOf = (item: any): number | null => {
  const n = parseFloat(item?.odds?.decimal?.value);
  return n > 1 ? n : null;
};
const targetOf = (item: any): number | null => (typeof item?.current?.target?.value === 'number' ? item.current.target.value : null);
const playerOf = (item: any) => String(item.athlete?.$ref || '').match(/\/athletes\/(\d+)/)?.[1];

function parsePlayerLines(items: any[]): NbaPlayerLine[] {
  const oneSided: NbaPlayerLine[] = [];
  const pairs = new Map<string, { playerId: string; metric: NbaMetric; line: number; prices: (number | null)[] }>();
  for (const item of items) {
    const [playerId, target, price, name] = [playerOf(item), targetOf(item), priceOf(item), item.type?.name];
    if (!playerId || target === null) continue;
    if (AT_LEAST[name] && price) oneSided.push({ playerId, metric: AT_LEAST[name], line: target - 0.5, over: price, under: null });
    if (!TWO_SIDED[name]) continue;
    const key = `${playerId}_${name}_${target}`;
    const pair = pairs.get(key) || { playerId, metric: TWO_SIDED[name], line: target, prices: [] };
    pair.prices.push(price);
    pairs.set(key, pair);
  }
  const twoSided: NbaPlayerLine[] = [...pairs.values()]
    .filter((p) => p.prices.length === 2 && isCoherent(p.prices[0], p.prices[1]))
    .map(({ prices, ...p }) => ({ ...p, over: prices[0]!, under: prices[1]! }));

  // ESPN does not label over / under. The first price is "over": checked on 2026-12-28 against the "N or more" markets
  // (195 of 195). It is checked again for every game, and hidden if the order ever changes.
  const same = (a: NbaPlayerLine, b: NbaPlayerLine) => a.playerId === b.playerId && a.metric === b.metric && a.line === b.line;
  let [agree, disagree] = [0, 0];
  for (const p of twoSided) {
    const check = oneSided.find((o) => same(o, p));
    if (!check || Math.abs(p.over - p.under!) < 0.06) continue;
    if (Math.abs(check.over - p.over) < Math.abs(check.over - p.under!)) agree++;
    else disagree++;
  }
  if (disagree > agree * 0.1) {
    console.error(`NBA player lines hidden: over / under order not confirmed (${agree} vs ${disagree})`);
    return oneSided;
  }
  return [...twoSided, ...oneSided.filter((o) => !twoSided.some((p) => same(o, p)))];
}

function parseTeamPoints(items: any[], teamId: string): NbaTeamLine[] {
  const byLine = new Map<number, (number | null)[]>();
  for (const item of ofType(items, 'Team Total Points').filter((i) => teamIdOf(i) === teamId)) {
    const line = targetOf(item);
    if (line !== null) byLine.set(line, [...(byLine.get(line) || []), priceOf(item)]);
  }
  return [...byLine]
    .filter(([, p]) => p.length === 2 && isCoherent(p[0], p[1]))
    .map(([line, [over, under]]) => ({ line, over: over!, under: under! }));
}

const fetchContext = (game: NbaGame): Promise<Pick<NbaGameData, 'injuries' | 'predictor'>> =>
  cached(`context_${game.id}`, DETAIL_CACHE_MS, async () => {
    const data = await espnJson(`${SITE}/summary?event=${game.id}`);
    const injuries: NbaInjury[] | null = Array.isArray(data?.injuries)
      ? data.injuries.flatMap((t: any) =>
          (t.injuries || []).filter((i: any) => i.athlete?.id).map((i: any) => ({
            playerId: String(i.athlete.id), name: i.athlete.displayName, teamId: String(t.team?.id), isOut: /^(out|suspension)/i.test(i.status || ''),
          }))
        )
      : null;
    const home = toNumber(data?.predictor?.homeTeam?.gameProjection);
    return { injuries, predictor: home === null ? null : { home: Math.round(home), away: 100 - Math.round(home) } };
  });

/** Everything the game page needs. Odds, injuries and predictor only matter before the game. */
export async function fetchNbaGameData(
  date: string, eventId: string, lane: Lane = 'history',
  /** In the review of the day a failure must be seen: without its odds a game would look like one without picks. */
  needsOdds = false
): Promise<NbaGameData | null> {
  const game = (await fetchNbaGames(date)).find((g) => g.id === eventId);
  if (!game) return null;
  const isUpcoming = game.status === 'SCHEDULED';
  const optional = <T>(what: string, promise: Promise<T>): Promise<T | null> =>
    promise.catch((err) => {
      console.error(`NBA ${what} of ${eventId} not loaded:`, String(err));
      return null;
    });
  const [home, away, items, context] = await Promise.all([
    fetchHistory(game.home.id, game.away.id, game.startsAt, lane),
    fetchHistory(game.away.id, game.home.id, game.startsAt, lane),
    isUpcoming ? (needsOdds ? fetchProps('nba', eventId) : optional('odds', fetchProps('nba', eventId))) : null,
    isUpcoming ? optional('injuries', fetchContext(game)) : null,
  ]);
  return {
    game, home, away,
    playerLines: parsePlayerLines(items || []),
    teamPoints: { home: parseTeamPoints(items || [], game.home.id), away: parseTeamPoints(items || [], game.away.id) },
    injuries: context?.injuries ?? null,
    predictor: context?.predictor ?? null,
  };
}

const reviewDay = createReview('NBA picks', async (g: NbaGame, date) => {
  const data = await fetchNbaGameData(date, g.id, 'background', true);
  const best = data && bestOfGame(data);
  await rememberPicks({
    matchId: g.id, sport: 'nba', leagueSlug: 'nba', league: 'NBA', homeName: g.home.name, awayName: g.away.name, dateKey: g.dateKey, startsAt: Date.parse(g.startsAt),
  }, best);
  if (data) {
    await noteClosing({ matchId: g.id, dateKey: g.dateKey, startsAt: Date.parse(g.startsAt) }, (s) => (s.kind === 'nba' ? currentNbaPrice(s, data) : null));
  }
  return { best, hasPlayerOdds: Boolean(data?.playerLines.length) };
});

/** Best market of every upcoming game of a day. */
export async function fetchNbaDayPicks(date: string): Promise<NbaDayPicks> {
  const upcoming = (await fetchNbaGames(date)).filter((g) => g.status === 'SCHEDULED');
  const { results, isPartial, updatedAt } = await reviewDay(date, upcoming);
  const found = results.flatMap((r) => (r.best ? [r.best] : []));
  return {
    value: found.map((f) => f.value).sort((a, b) => b.ev - a.ev),
    likely: found.flatMap((f) => (f.likely ? [f.likely] : [])).sort((a, b) => b.estimate - a.estimate),
    reviewed: results.length,
    upcoming: upcoming.length,
    withoutPlayerOdds: results.filter((r) => !r.hasPlayerOdds).length,
    isPartial,
    updatedAt,
  };
}
