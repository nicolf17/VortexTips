// Extra pre-match markets that ESPN publishes for DraftKings (undocumented feed, provider id 100).
import { espnJson } from './espnClient.ts';
import type { MatchMarkets, PlayerMetric, PlayerOdd, TrendOdds } from '../src/types/football.ts';

const CORE = 'https://sports.core.api.espn.com/v2/sports';
const PAGE_SIZE = 1000; // larger values silently fall back to 25 items per page
const CACHE_MS = 10 * 60 * 1000;
const PLAYERS_SHOWN = 6;

const propsCache = new Map<string, { items: any[] | null; timestamp: number }>();
const athleteNames = new Map<string, string>();

export async function fetchProps(leagueSlug: string, eventId: string): Promise<any[] | null> {
  const key = `${leagueSlug}_${eventId}`;
  const cached = propsCache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_MS) return cached.items;

  const url = `${CORE}/${leagueSlug === 'nba' ? 'basketball' : 'soccer'}/leagues/${leagueSlug}/events/${eventId}/competitions/${eventId}/odds/100/propBets?limit=${PAGE_SIZE}`;
  const first = await espnJson(url);
  let items: any[] | null = first?.items || null;
  if (items && first.pageCount > 1) {
    const rest = await Promise.all(
      Array.from({ length: first.pageCount - 1 }, (_, i) => espnJson(`${url}&page=${i + 2}`))
    );
    items = items.concat(...rest.map((page) => page?.items || []));
  }
  propsCache.set(key, { items, timestamp: Date.now() });
  return items;
}

export const ofType = (items: any[], name: string) => items.filter((i) => i.type?.name === name);
const price = (item: any): number | null => {
  const value = item?.current?.over?.decimal;
  return typeof value === 'number' && value > 1 ? value : null;
};

/** Both sides of a market must add up to 100% plus a normal bookmaker margin. */
export const isCoherent = (a: number | null, b: number | null): boolean => {
  if (!a || !b) return false;
  const book = 1 / a + 1 / b;
  return book > 0.98 && book < 1.25;
};

// ESPN does not label yes / no. The first entry is "yes": checked on 2026-12-28 against the
// probability implied by the 1X2 and goals odds (26 of 26 clear cases).
function parseBtts(items: any[]) {
  const [yes, no] = ofType(items, 'Both Teams To Score').map(price);
  return isCoherent(yes, no) ? { yes: yes!, no: no! } : null;
}

// Nor over / under. The first entry of each line is "over"; its price must rise with the line,
// so if ESPN ever changes the order the market is hidden instead of shown swapped.
function parseLines(entries: any[], minLines: number) {
  const byLine = new Map<number, (number | null)[]>();
  for (const item of entries) {
    const line = item.current?.target?.value;
    if (typeof line === 'number') byLine.set(line, [...(byLine.get(line) || []), price(item)]);
  }
  const lines = [...byLine.entries()]
    .filter(([, p]) => p.length === 2 && isCoherent(p[0], p[1]))
    .map(([line, [over, under]]) => ({ line, over: over!, under: under! }))
    .sort((a, b) => a.line - b.line);
  const ordered = lines.length >= minLines && lines.every((l, i) => i === 0 || l.over > lines[i - 1].over);
  return ordered ? lines : [];
}

const parseCorners = (items: any[]) => parseLines(ofType(items, 'Total Corners'), 2);

export const teamIdOf = (item: any): string | undefined => String(item.team?.$ref || '').match(/\/teams\/(\d+)/)?.[1];

// "N or more" markets of the players; a card or a goal at any time is the same as "1 or more"
const PLAYER_MARKETS: Record<string, PlayerMetric> = {
  'Shots Milestones': 'shots',
  'Shots on Target Milestones': 'shotsOnTarget',
  'Anytime Goalscorer': 'goals',
  'To Score 2+ Goals': 'goals',
  'Assists Milestones': 'assists',
  'To Receive a Card': 'cards',
  'Fouls Committed Milestones': 'fouls',
};

/** Every published line that can be compared with the match history. */
export async function fetchTrendOdds(
  leagueSlug: string, eventId: string, homeId: string, awayId: string
): Promise<TrendOdds | null> {
  const items = await fetchProps(leagueSlug, eventId);
  if (!items) return null;
  const teamLines = (market: string, id: string) => {
    // Teams often have a single line, whose order cannot be checked alone: same feed and order as the totals
    return parseLines(ofType(items, market).filter((i) => teamIdOf(i) === id), 1);
  };
  return {
    btts: parseBtts(items),
    goals: { match: [], home: teamLines('Team Total Goals', homeId), away: teamLines('Team Total Goals', awayId) },
    corners: {
      match: parseCorners(items),
      home: teamLines('Team Total Corners', homeId),
      away: teamLines('Team Total Corners', awayId),
    },
    players: items.flatMap((item) => {
      const metric = PLAYER_MARKETS[item.type?.name];
      const playerId = String(item.athlete?.$ref || '').match(/\/athletes\/(\d+)/)?.[1];
      const odd = price(item);
      if (!metric || !playerId || !odd) return [];
      const atLeast = item.type.name === 'To Score 2+ Goals' ? 2 : item.current?.target?.value ?? 1;
      return [{ playerId, metric, line: atLeast - 0.5, odd }];
    }),
  };
}

function parseDoubleChance(items: any[], homeId: string, awayId: string) {
  const entries = ofType(items, 'Double Chance');
  const forTeam = (id: string) =>
    price(entries.find((e) => id && teamIdOf(e) === id));
  const homeOrDraw = forTeam(homeId);
  const awayOrDraw = forTeam(awayId);
  const homeOrAway = price(entries.find((e) => !e.team));
  return homeOrDraw && awayOrDraw && homeOrAway ? { homeOrDraw, awayOrDraw, homeOrAway } : null;
}

async function athleteName(ref: string): Promise<string | null> {
  const id = ref.match(/\/athletes\/(\d+)/)?.[1];
  if (!id) return null;
  if (!athleteNames.has(id)) {
    try {
      const data = await espnJson(ref.replace('http://', 'https://'));
      if (!data?.displayName) return null;
      athleteNames.set(id, data.displayName);
    } catch {
      return null;
    }
  }
  return athleteNames.get(id)!;
}

/** Players with the lowest odds, i.e. the most likely ones according to the bookmaker. */
async function parsePlayers(items: any[], market: string): Promise<PlayerOdd[]> {
  const top = ofType(items, market)
    .map((i) => ({ ref: String(i.athlete?.$ref || ''), odd: price(i) }))
    .filter((p): p is { ref: string; odd: number } => Boolean(p.ref && p.odd))
    .sort((a, b) => a.odd - b.odd)
    .slice(0, PLAYERS_SHOWN);
  const named = await Promise.all(top.map(async (p) => ({ name: await athleteName(p.ref), odd: p.odd })));
  return named.filter((p): p is PlayerOdd => p.name !== null);
}

function latestUpdate(items: any[]): string | null {
  const relevant = ['Both Teams To Score', 'Total Corners', 'Double Chance'].flatMap((n) => ofType(items, n));
  const dates = (relevant.length ? relevant : items).map((i) => i.lastUpdated).filter(Boolean).sort();
  return dates[0] || null; // the oldest one, so the app never looks fresher than it is
}

/** Markets shown in the list of the day: no player names, so one request per match. */
export async function fetchBasicMarkets(leagueSlug: string, eventId: string) {
  const items = await fetchProps(leagueSlug, eventId);
  if (!items) return null;
  return { btts: parseBtts(items), corners: parseCorners(items) };
}

export async function fetchMatchMarkets(
  leagueSlug: string,
  eventId: string,
  homeId: string,
  awayId: string
): Promise<MatchMarkets | null> {
  const items = await fetchProps(leagueSlug, eventId);
  if (!items) return null;
  const [scorers, cards] = await Promise.all([
    parsePlayers(items, 'Anytime Goalscorer'),
    parsePlayers(items, 'To Receive a Card'),
  ]);
  return {
    provider: 'DraftKings',
    lastUpdated: latestUpdate(items),
    btts: parseBtts(items),
    corners: parseCorners(items),
    doubleChance: parseDoubleChance(items, homeId, awayId),
    scorers,
    cards,
  };
}
