// Betano's prices for the picks of the day, from OddsPapi. Its free plan allows 250 requests a month, so the clock asks at
// fixed hours, with up to five leagues in each request, and never beyond what corresponds to the day of the month.
// Without ODDSPAPI_KEY and the database nothing is asked and the picks are shown as before.
import { kickoffAt } from '../src/utils/dateUtils.ts';
import type { BetanoPrice, PickSelection } from '../src/types/football.ts';
import type { NbaSelection } from '../src/types/nba.ts';
import { fetchDayTrends } from './dayTrendsService.ts';
import { fetchRealMatches, originalNames } from './espnService.ts';
import { fetchNbaDayPicks, fetchNbaGames } from './nbaService.ts';
import { readShared, readTable, writeRow, writeShared } from './sharedCache.ts';
import { hasStore, redis } from './store.ts';

type Sport = 'football' | 'nba';
const KEY = process.env.ODDSPAPI_KEY?.trim();
const BOOK = 'betano';
const isOn = () => Boolean(KEY && hasStore);

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY_S = 24 * 3600;
const SPORT_ID: Record<Sport, number> = { football: 10, nba: 11 };
/** Hours of Colombia (UTC-5, no summer time) at which each sport is asked. The last one of football is for the next morning. */
const SLOTS: Record<Sport, number[]> = { football: [6.5, 11.5, 20], nba: [11.5, 17] };
const SLOT_MS = 3 * HOUR; // a turn nobody took in this time is left
const AHEAD_MS = 20 * HOUR;
const MAX_TRIES = 6;
const MAX_REQUESTS = 240; // of 250
const SPARE = 10; // what the first days may take in advance

// ---------- Requests ----------

class NoBudget extends Error {}

/** The key travels in the address, so errors only say the path and the service's own code. */
async function ask(path: string, params: Record<string, string>): Promise<any> {
  const now = new Date();
  const counter = `betano_requests:${now.toISOString().slice(0, 7)}`;
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  // Counted before asking: the service counts failures too
  const [used] = await redis(['INCR', counter], ['EXPIRE', counter, 40 * DAY_S]);
  if (used > Math.min(MAX_REQUESTS, (MAX_REQUESTS * now.getUTCDate()) / daysInMonth + SPARE)) {
    await redis(['DECR', counter]);
    throw new NoBudget(`${used - 1} requests used this month`);
  }
  let res: Response;
  try {
    res = await fetch(`https://api.oddspapi.io/v4/${path}?${new URLSearchParams({ ...params, apiKey: KEY! })}`, { signal: AbortSignal.timeout(35000) });
  } catch {
    throw new Error(`${path}: no answer`);
  }
  const body = await res.json().catch(() => null);
  if (body?.error?.code === 'REQUEST_LIMIT_EXCEEDED') throw new NoBudget('the service says the month is used up');
  if (!res.ok || !body) throw new Error(`${path}: ${res.status} ${body?.error?.code || ''}`);
  return body;
}

// ---------- Markets ----------

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** "Allen, Jarrett" and "Jarrett Allen Jr." are the same player. */
export const playerKey = (name: string) => plain(name).split(' ').filter((w) => !/^(jr|sr|ii|iii|iv)$/.test(w)).sort().join(' ');

const TEAM: Record<Sport, [string, string][]> = {
  football: [['goals', ''], ['corners', 'Corners - '], ['cards', 'Bookings - '], ['shots', 'Shots - '], ['shotsOnTarget', 'Shots On Goal - ']],
  nba: [['points', '']],
};
const PLAYER: Record<Sport, Record<string, string>> = {
  football: { Shots: 'shots', 'Shots On Goal': 'shotsOnTarget', Goals: 'goals', Assists: 'assists', 'Fouls Committed': 'fouls' },
  nba: {
    Points: 'points', Rebounds: 'rebounds', Assists: 'assists', '3 Point FG': 'threes', Steals: 'steals', Blocks: 'blocks', Turnovers: 'turnovers',
    'Points + Assists + Rebounds': 'pra', 'Points + Rebounds': 'pr', 'Points + Assists': 'pa', 'Assists + Rebounds': 'ra', 'Steals + Blocks': 'sb',
  },
};

/** [what it counts, whose: match, 1, 2 or player; line, [outcome id, outcome name]]. */
type Market = [string, string, number, [number, string][]];

/** null for the markets that the app never picks. */
export function readMarket(sport: Sport, m: any): Market | null {
  if (m.period !== 'fulltime' && m.period !== 'result') return null;
  const outcomes: [number, string][] = (m.outcomes || []).map((o: any) => [o.outcomeId, o.outcomeName]);
  const name = String(m.marketName).replace(/ (Full Time|\(incl\. overtime\))$/, '');
  const as = (metric: string, whose: string): Market => [metric, whose, Number(m.handicap) || 0, outcomes];
  if (sport === 'football') {
    if (name === 'Both Teams To Score') return as('btts', 'match');
    if (name === 'Anytime Goal Scorer') return as('goals', 'player');
    if (name === 'Player To Be Carded') return as('cards', 'player');
  }
  const player = /^(?:Over Under )?Player (.+)$/.exec(name);
  if (player) return PLAYER[sport][player[1]] ? as(PLAYER[sport][player[1]], 'player') : null;
  for (const [metric, prefix] of TEAM[sport]) {
    if (name === `${prefix}Over Under`) return as(metric, 'match');
    const team = [1, 2].find((n) => name === `${prefix}Over Under Team ${n}`);
    if (team) return as(metric, String(team));
  }
  return null;
}

async function loadMarkets(): Promise<Map<string, Market>> {
  let saved = await readShared<[string, Market][]>('betano_markets');
  if (!saved) {
    const all: any[] = await ask('markets', {});
    saved = all.flatMap((m) => {
      const sport = (['football', 'nba'] as const).find((s) => SPORT_ID[s] === m.sportId);
      const market = sport && readMarket(sport, m);
      return market ? [[String(m.marketId), market] as [string, Market]] : [];
    });
    if (!saved.length) throw new Error('markets: none known');
    await writeShared('betano_markets', saved, 30 * DAY_S);
  }
  return new Map(saved);
}

// ---------- Prices ----------

type Prices = Record<string, number>;
const priceKey = (metric: string, whose: string, side: string, line: number, player = '') => [metric, whose, side, line, player].join('|');

/** The open prices of a match that the app could pick. isSwapped: the service names the away team first. */
export function readPrices(odds: any, markets: Map<string, Market>, isSwapped: boolean): Prices | null {
  const book = odds?.bookmakerOdds?.[BOOK];
  if (!book?.markets || book.suspended || book.bookmakerIsActive === false) return null;
  const prices: Prices = {};
  const ladder: Prices = {}; // "4+" markets, used only where there is no over/under
  for (const [id, market] of Object.entries<any>(book.markets)) {
    const known = markets.get(id);
    if (!known || market.marketActive === false) continue;
    const [metric, whose, line, outcomes] = known;
    const scope = whose === 'match' || whose === 'player' ? whose : (whose === '1') !== isSwapped ? 'home' : 'away';
    for (const [outcomeId, outcome] of outcomes) {
      for (const p of Object.values<any>(market.outcomes?.[outcomeId]?.players || {})) {
        if (!p.active || !(p.price > 1) || (scope === 'player' && !p.playerName)) continue;
        const player = scope === 'player' ? playerKey(p.playerName) : '';
        const atLeast = /^(\d+)\+$/.exec(outcome);
        if (metric === 'btts') prices[priceKey(metric, scope, outcome.toLowerCase(), 0)] = p.price;
        else if (/^(over|under)$/i.test(outcome)) prices[priceKey(metric, scope, outcome.toLowerCase(), line, player)] = p.price;
        else if (atLeast) ladder[priceKey(metric, scope, 'over', Number(atLeast[1]) - 0.5, player)] = p.price;
        else if (outcome === 'Yes') ladder[priceKey(metric, scope, 'over', 0.5, player)] = p.price;
      }
    }
  }
  return { ...ladder, ...prices };
}

export function priceOf(s: PickSelection | NbaSelection, prices: Prices): number | null {
  if (s.kind === 'btts') return prices[priceKey('btts', 'match', s.side, 0)] ?? null;
  if (s.kind === 'total') return prices[priceKey(s.metric, s.scope, s.side, s.line)] ?? null;
  if (s.kind === 'player') return prices[priceKey(s.metric, 'player', 'over', s.line, playerKey(s.playerName))] ?? null;
  if (s.market === 'total') return prices[priceKey(s.metric, s.scope, s.side, s.line)] ?? null;
  if (s.market === 'player') return prices[priceKey(s.metric, 'player', s.side, s.line, playerKey(s.playerName))] ?? null;
  return null;
}

// ---------- Matches ----------

/** [id, league id, start, first team, second team]. */
type Fixture = [string, number, number, string, string];
interface Wanted {
  id: string;
  dateKey: string;
  startsAt: number;
  home: string;
  away: string;
}

const COMMON = /^(fc|cf|sc|ac|as|cd|ca|ud|sd|club|de|del|la|the|city|united|real|sporting|atletico|athletic|deportivo)$/;
const OTHER_TEAM = /^(u\d\d|women|ladies|femenino|reserves?|ii|b|w)$/; // youth, women's and second teams
/** 0 to 1: how much of the shorter name is in the other one. */
function likeness(a: string, b: string): number {
  const [x, y] = [plain(a).split(' '), plain(b).split(' ')];
  if (x.some((w) => OTHER_TEAM.test(w)) !== y.some((w) => OTHER_TEAM.test(w))) return 0;
  const weight = (w: string) => (COMMON.test(w) ? 0.3 : 1);
  const same = (v: string, w: string) => v === w || (Math.min(v.length, w.length) >= 3 && (v.startsWith(w) || w.startsWith(v)));
  const total = (words: string[]) => words.reduce((sum, w) => sum + weight(w), 0);
  return total(x.filter((v) => y.some((w) => same(v, w)))) / Math.min(total(x), total(y));
}

/** The same match in the service, and whether it names the teams the other way round. Doubtful ones are left out. */
export function findFixture(m: Wanted, fixtures: Fixture[]): { fixture: Fixture; isSwapped: boolean } | null {
  const [homeNames, awayNames] = [m.home, m.away].map((name) => [name, ...originalNames(name)]); // the app shows some in Spanish
  const best = (names: string[], other: string) => Math.max(...names.map((name) => likeness(name, other)));
  const found = fixtures
    .filter((f) => Math.abs(f[2] - m.startsAt) <= 30 * MINUTE)
    .flatMap((fixture) => [false, true].map((isSwapped) => {
      const [first, second] = isSwapped ? [fixture[4], fixture[3]] : [fixture[3], fixture[4]];
      const [home, away] = [best(homeNames, first), best(awayNames, second)];
      return { fixture, isSwapped, score: Math.min(home, away) >= 0.3 ? home + away : 0 };
    }))
    .filter((c) => c.score >= 1)
    .sort((a, b) => b.score - a.score);
  return found[0] && found[0].score > (found[1]?.score ?? 0) ? found[0] : null;
}

async function loadFixtures(sport: Sport, isEnough: (f: Fixture[]) => boolean): Promise<Fixture[]> {
  const key = `betano_fixtures:${sport}`;
  const saved = await readShared<{ at: number; list: Fixture[] }>(key);
  if (saved && (isEnough(saved.list) || Date.now() - saved.at < 12 * HOUR)) return saved.list;
  const answer: any[] = await ask('fixtures', {
    sportId: String(SPORT_ID[sport]), from: new Date().toISOString(), to: new Date(Date.now() + 4 * 24 * HOUR).toISOString(),
    statusId: '0', hasOdds: 'true', bookmakers: BOOK,
  });
  const list = answer.map((f): Fixture => [f.fixtureId, f.tournamentId, Date.parse(f.startTime), f.participant1Name, f.participant2Name]);
  await writeShared(key, { at: Date.now(), list }, 4 * DAY_S);
  return list;
}

const LOAD = {
  football: async (date: string) => {
    const [matches, picks] = await Promise.all([fetchRealMatches(date), fetchDayTrends(date)]);
    return {
      isPartial: picks.isPartial,
      ids: [...picks.value, ...picks.likely].map((p) => p.matchId),
      matches: matches.map((m): Wanted => ({ id: m.id, dateKey: m.dateKey, startsAt: kickoffAt(m.dateKey, m.startTime) ?? 0, home: m.homeTeam.name, away: m.awayTeam.name })),
    };
  },
  nba: async (date: string) => {
    const [games, picks] = await Promise.all([fetchNbaGames(date), fetchNbaDayPicks(date)]);
    return {
      isPartial: picks.isPartial,
      ids: [...picks.value, ...picks.likely].map((p) => p.gameId),
      matches: games.map((g): Wanted => ({ id: g.id, dateKey: g.dateKey, startsAt: Date.parse(g.startsAt), home: g.home.name, away: g.away.name })),
    };
  },
};

// ---------- Turns ----------

interface Turn {
  slot: number;
  done: string[];
  tries: number;
  isOver: boolean;
}
interface Row {
  at: number;
  prices: Prices;
}

const TURNS = 'betano_turns';
const tableOf = (dateKey: string) => `betano_prices:${dateKey}`;
const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

/** When the latest turn of a sport began, or null when it is too late for it. */
function currentSlot(sport: Sport, now: number): number | null {
  const midnight = Date.parse(`${dayOf(now)}T00:00:00-05:00`);
  const last = SLOTS[sport].map((h) => midnight + h * HOUR).filter((at) => at <= now).pop();
  return last && now - last < SLOT_MS ? last : null;
}

/** Takes one step of the turn in course: at most one request of prices. Null when there is nothing to do. */
export async function refreshBetano(): Promise<string | null> {
  if (!isOn()) return null;
  const now = Date.now();
  const slots = (['football', 'nba'] as const).flatMap((sport) => {
    const slot = currentSlot(sport, now);
    return slot ? [{ sport, slot }] : [];
  });
  if (!slots.length) return null;
  const turns = new Map(await readTable<Turn>(TURNS));
  const next = slots
    .map(({ sport, slot }) => ({ sport, turn: turns.get(sport)?.slot === slot ? turns.get(sport)! : { slot, done: [], tries: 0, isOver: false } }))
    .find((t) => !t.turn.isOver);
  if (!next) return null;
  const { sport, turn } = next;

  // Two rounds of the clock at once would pay twice for the same prices
  const [isMine] = await redis(['SET', 'betano_lock', '1', 'NX', 'EX', 90]);
  if (!isMine) return null;
  try {
    const days = [...new Set([dayOf(now), dayOf(now + AHEAD_MS)])];
    const loaded = await Promise.all(days.map((d) => LOAD[sport](d)));
    if (loaded.some((l) => l.isPartial) && now - turn.slot < 30 * MINUTE) return null; // the picks are still being prepared
    const wanted = loaded
      .flatMap((l) => l.matches.filter((m) => l.ids.includes(m.id)))
      .filter((m) => m.startsAt > now + 5 * MINUTE && m.startsAt < now + AHEAD_MS && !turn.done.includes(m.id));
    if (!wanted.length || turn.tries >= MAX_TRIES) {
      turn.isOver = true;
      return `betano ${sport}: done`;
    }

    turn.tries++;
    await writeRow(TURNS, sport, turn, 3 * DAY_S); // before asking: a round that is cut short counts too
    const markets = await loadMarkets();
    const fixtures = await loadFixtures(sport, (list) => wanted.every((m) => findFixture(m, list)));
    const matched = wanted.flatMap((m) => {
      const found = findFixture(m, fixtures);
      return found ? [{ ...found, match: m }] : [];
    });
    const lost = wanted.filter((m) => !matched.some((x) => x.match === m));
    if (lost.length) console.log(`Not found in Betano: ${lost.map((m) => `${m.home} - ${m.away}`).join(', ')}`);
    turn.done.push(...lost.map((m) => m.id));
    if (!matched.length) return `betano ${sport}: none found`;

    const leagues = [...new Set(matched.map((x) => x.fixture[1]))].slice(0, 5);
    const batch = matched.filter((x) => leagues.includes(x.fixture[1]));
    const answer = batch.length === 1
      ? await ask('odds', { fixtureId: batch[0].fixture[0], bookmakers: BOOK })
      : await ask('odds-by-tournaments', { tournamentIds: leagues.join(','), bookmaker: BOOK });
    const byId = new Map<string, any>((Array.isArray(answer) ? answer : [answer]).map((o: any) => [o.fixtureId, o]));
    let priced = 0;
    for (const { match, fixture, isSwapped } of batch) {
      const prices = readPrices(byId.get(fixture[0]), markets, isSwapped);
      if (prices && Object.keys(prices).length) {
        await writeRow(tableOf(match.dateKey), match.id, { at: Date.now(), prices } satisfies Row, 3 * DAY_S);
        priced++;
      }
      turn.done.push(match.id);
    }
    return `betano ${sport}: ${priced} of ${batch.length}`;
  } catch (err) {
    if (err instanceof NoBudget) turn.isOver = true;
    console.error(`Betano prices of ${sport} not loaded:`, err instanceof Error ? err.message : 'unknown');
    return `betano ${sport}: failed`;
  } finally {
    await writeRow(TURNS, sport, turn, 3 * DAY_S);
    await redis(['DEL', 'betano_lock']).catch(() => {}); // it also ends by itself
  }
}

type Priceable = { selection: PickSelection | NbaSelection } & ({ matchId: string } | { gameId: string });
/** The picks of a day with what Betano paid for each one the last time it was asked. */
export async function withBetano<P extends Priceable, T extends { value: P[]; likely: P[] }>(date: string, picks: T): Promise<T> {
  if (!isOn()) return picks;
  const rows = new Map(await readTable<Row>(tableOf(date)));
  if (!rows.size) return picks;
  const add = (p: P): P & { betano?: BetanoPrice } => {
    const row = rows.get('matchId' in p ? p.matchId : p.gameId);
    return row ? { ...p, betano: { odd: priceOf(p.selection, row.prices), at: row.at } } : p;
  };
  return { ...picks, value: picks.value.map(add), likely: picks.likely.map(add) };
}
