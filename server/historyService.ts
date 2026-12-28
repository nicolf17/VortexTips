// Finished matches from ESPN, reduced to the numbers the charts, the picks and the referee table use.
import fs from 'fs';
import path from 'path';
import type {
  HistoryGame, LeagueReferees, MatchRecord, PlayerGame, RecordTeam, RefereeStats, TeamCounts,
} from '../src/types/football.ts';
import { average } from '../src/utils/trends.ts';
import { espnJson, type Lane } from './espnClient.ts';
import { translateTeamName } from './espnService.ts';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const RECENT_GAMES = 20;
const H2H_GAMES = 10;
const LEAGUE_MATCHES = 40; // for the league averages
const REFEREE_MATCHES = 80;
const LIST_CACHE_MS = 6 * 3600 * 1000; // teams play every few days, and every list avoided is a request less

// ---- Finished matches never change, so they are kept on disk ----
export const CACHE_DIR = path.resolve(process.cwd(), '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'matches-v1.json');
const LISTS_FILE = path.join(CACHE_DIR, 'lists-v1.json');
const MAX_RECORDS = 8000;
export const readSaved = <T>(file: string): T[] => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return []; // First run, or an unreadable file: it is built again
  }
};
export const writeSaved = (file: string, items: unknown[]) => {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const temp = `${file}.${process.pid}`;
  fs.writeFileSync(temp, JSON.stringify(items));
  fs.renameSync(temp, file);
};
const records = new Map(readSaved<MatchRecord>(CACHE_FILE).map((r) => [r.id, r]));
const lists = new Map(
  readSaved<[string, { data: unknown; timestamp: number }]>(LISTS_FILE).filter(([, l]) => Date.now() - l.timestamp < LIST_CACHE_MS)
);
let saveTimer: NodeJS.Timeout | null = null;
function saveSoon() {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    try {
      while (records.size > MAX_RECORDS) records.delete(records.keys().next().value!);
      writeSaved(CACHE_FILE, [...records.values()]);
      writeSaved(LISTS_FILE, [...lists]);
    } catch (err) {
      console.error('Match history not saved to disk:', String(err));
    }
  }, 3000);
}

export const toNumber = (v: unknown): number | null => {
  const n = parseFloat(String(v ?? ''));
  return Number.isNaN(n) ? null : n;
};

/** What a football player has done in a match, from their entry in the squad. */
export function playerCounts(p: any): PlayerGame['stats'] {
  const s = (name: string) => toNumber(p.stats?.find((x: any) => x.name === name)?.value);
  const [yellow, red] = [s('yellowCards'), s('redCards')];
  return {
    shots: s('totalShots'),
    shotsOnTarget: s('shotsOnTarget'),
    goals: s('totalGoals'),
    assists: s('goalAssists'),
    cards: yellow === null || red === null ? null : yellow + red,
    fouls: s('foulsCommitted'),
    foulsSuffered: s('foulsSuffered'),
  };
}

export function parseTeam(data: any, side: 'home' | 'away'): RecordTeam | null {
  const comp = data.header?.competitions?.[0]?.competitors?.find((c: any) => c.homeAway === side);
  if (!comp) return null;
  const id = String(comp.team?.id || comp.id);
  const box = (data.boxscore?.teams || []).find((t: any) => String(t.team?.id) === id);
  const stat = (name: string) => toNumber(box?.statistics?.find((s: any) => s.name === name)?.displayValue);
  const stats: TeamCounts = {
    goals: toNumber(comp.score),
    shots: stat('totalShots'),
    shotsOnTarget: stat('shotsOnTarget'),
    corners: stat('wonCorners'),
    cards: stat('yellowCards'),
    fouls: stat('foulsCommitted'),
  };
  const roster = (data.rosters || []).find((r: any) => String(r.team?.id) === id);
  const players: PlayerGame[] = (roster?.roster || [])
    .filter((p: any) => p.athlete?.id && (p.starter || p.subbedIn) && p.stats?.length)
    .map((p: any) => ({
      id: String(p.athlete.id),
      name: p.athlete.displayName || 'No disponible',
      starter: Boolean(p.starter),
      stats: playerCounts(p),
    }));
  return {
    id,
    name: translateTeamName(comp.team?.displayName || 'No disponible'),
    shortName: comp.team?.abbreviation || '',
    stats,
    players,
  };
}

const inFlight = new Map<string, Promise<MatchRecord | null>>();

/** null when the match is not over or ESPN has no summary of it. */
export function fetchRecord(leagueSlug: string, eventId: string, lane: Lane = 'history'): Promise<MatchRecord | null> {
  const known = records.get(eventId);
  if (known) return Promise.resolve(known);
  const pending = inFlight.get(eventId);
  if (pending) return pending;

  const request = (async () => {
    const data = await espnJson(`${SITE}/${leagueSlug}/summary?event=${eventId}`, lane);
    const comp = data?.header?.competitions?.[0];
    const type = comp?.status?.type;
    if (type?.state !== 'post' || !type.completed) return null;
    const [home, away] = [parseTeam(data, 'home'), parseTeam(data, 'away')];
    if (!home || !away) return null;
    const record: MatchRecord = {
      id: eventId,
      date: comp.date,
      leagueSlug,
      beyond90: /AET|PEN|EXTRA/i.test(`${type.name} ${type.detail}`),
      referee: data.gameInfo?.officials?.[0]?.displayName || null,
      home,
      away,
    };
    // Just finished or without statistics: ESPN may still complete it, so it is asked again next time
    const isSettled = Date.now() - new Date(record.date).getTime() > 6 * 3600 * 1000;
    if (isSettled && home.stats.shots !== null) {
      records.set(eventId, record);
      saveSoon();
    }
    return record;
  })().finally(() => inFlight.delete(eventId));
  inFlight.set(eventId, request);
  return request;
}

interface Listed {
  id: string;
  date: string;
  leagueSlug: string;
  opponentId: string;
}

const loadingLists = new Map<string, Promise<any>>();
function cachedList<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = lists.get(key);
  if (cached && Date.now() - cached.timestamp < LIST_CACHE_MS) return Promise.resolve(cached.data as T);
  const pending = loadingLists.get(key);
  if (pending) return pending;
  const request = load()
    .then((data) => {
      lists.set(key, { data, timestamp: Date.now() });
      saveSoon();
      return data;
    })
    .finally(() => loadingLists.delete(key));
  loadingLists.set(key, request);
  return request;
}

// Club friendlies say little about a competitive match; those of national teams are kept
const isClubFriendly = (slug: string) => slug === 'club.friendly' || slug.startsWith('friendly.');

/** Finished matches of a team over the last two seasons, newest first. */
const listTeamMatches = (leagueSlug: string, teamId: string, lane: Lane): Promise<Listed[]> =>
  cachedList(`${leagueSlug}_${teamId}`, async () => {
    const year = new Date().getFullYear();
    const load = async (slug: string) =>
      (await Promise.all([year, year - 1].map((y) => espnJson(`${SITE}/${slug}/teams/${teamId}/schedule?season=${y}`, lane))))
        .flatMap((s) => s?.events || []);
    let events = await load('all');
    if (events.length === 0) events = await load(leagueSlug);
    const byId = new Map<string, Listed>();
    for (const e of events) {
      const comp = e.competitions?.[0];
      const slug = e.league?.slug || leagueSlug;
      if (comp?.status?.type?.state !== 'post' || !comp.status.type.completed || isClubFriendly(slug)) continue;
      const opponent = comp.competitors?.find((c: any) => String(c.team?.id || c.id) !== teamId);
      byId.set(String(e.id), {
        id: String(e.id), date: e.date, leagueSlug: slug, opponentId: String(opponent?.team?.id || opponent?.id || ''),
      });
    }
    return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date));
  });

/**
 * The latest matches of a team before the one being viewed, plus older meetings with the same rival.
 * It fails as a whole if a match cannot be loaded: a sample with holes would give misleading percentages.
 */
export async function fetchTeamHistory(
  leagueSlug: string, teamId: string, rivalId: string, eventId: string, lane: Lane = 'history'
): Promise<HistoryGame[]> {
  const all = await listTeamMatches(leagueSlug, teamId, lane);
  const viewed = all.find((m) => m.id === eventId);
  const earlier = viewed ? all.filter((m) => m.id !== eventId && m.date < viewed.date) : all;
  const recentGames = earlier.slice(0, RECENT_GAMES);
  const older = earlier.slice(RECENT_GAMES).filter((m) => m.opponentId === rivalId).slice(0, H2H_GAMES);

  const games = await Promise.all(
    [...recentGames, ...older].map(async (m, i): Promise<HistoryGame | null> => {
      const record = await fetchRecord(m.leagueSlug, m.id, lane);
      if (!record || record.beyond90) return null;
      const isHome = record.home.id === teamId;
      const [own, rival] = isHome ? [record.home, record.away] : [record.away, record.home];
      return {
        id: record.id,
        date: record.date,
        leagueSlug: record.leagueSlug,
        opponentId: rival.id,
        opponent: rival.name,
        opponentShort: rival.shortName,
        isHome,
        own: own.stats,
        against: rival.stats,
        players: own.players,
        h2hOnly: i >= recentGames.length,
      };
    })
  );
  return games.filter((g): g is HistoryGame => g !== null);
}

const round = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

/** Cards and fouls per referee over the latest matches of a league. */
export const fetchLeagueReferees = (leagueSlug: string): Promise<LeagueReferees> =>
  cachedList(`referees_${leagueSlug}`, async () => {
    const year = new Date().getFullYear();
    const events = (
      await Promise.all([year, year - 1].map((y) => espnJson(`${SITE}/${leagueSlug}/scoreboard?dates=${y}&limit=500`, 'history')))
    ).flatMap((s) => s?.events || []);
    const over = [...new Map(events.map((e: any) => [String(e.id), e])).values()]
      .filter((e: any) => e.status?.type?.state === 'post' && e.status.type.completed)
      .sort((x: any, y: any) => y.date.localeCompare(x.date));
    const load = (e: any) => fetchRecord(leagueSlug, String(e.id));
    const withCards = (r: MatchRecord | null): r is MatchRecord =>
      r !== null && r.home.stats.cards !== null && r.away.stats.cards !== null;
    const games = (await Promise.all(over.slice(0, LEAGUE_MATCHES).map(load))).filter(withCards);

    // In October 2026 ESPN stopped naming the referee. Find the latest match that has one, halving the
    // range each time, and count from there.
    let start = 0;
    if (!games.some((r) => r.referee)) {
      let [low, high] = [Math.min(LEAGUE_MATCHES, over.length), over.length];
      while (low < high) {
        const middle = (low + high) >> 1;
        if ((await load(over[middle]))?.referee) high = middle;
        else low = middle + 1;
      }
      start = low;
    }
    const named = (await Promise.all(over.slice(start, start + REFEREE_MATCHES).map(load))).filter(
      (r): r is MatchRecord => withCards(r) && r.referee !== null
    );

    const both = (r: MatchRecord, metric: 'cards' | 'fouls') => {
      const [h, a] = [r.home.stats[metric], r.away.stats[metric]];
      return h === null || a === null ? null : h + a;
    };
    const summarize = (list: MatchRecord[]) => ({
      matches: list.length,
      yellowAvg: round(average(list.map((r) => both(r, 'cards')))),
      foulsAvg: round(average(list.map((r) => both(r, 'fouls')))),
    });
    const byReferee = new Map<string, MatchRecord[]>();
    for (const r of named) byReferee.set(r.referee!, [...(byReferee.get(r.referee!) || []), r]);
    const referees: RefereeStats[] = [...byReferee]
      .map(([name, list]) => ({ name, ...summarize(list) }))
      .sort(
        // An average of one or two matches must not lead the table
        (a, b) => Number(b.matches >= 5) - Number(a.matches >= 5) || (b.yellowAvg ?? -1) - (a.yellowAvg ?? -1)
      );
    const range = (list: MatchRecord[]) => {
      const dates = list.map((r) => r.date).sort();
      return [dates[0] || null, dates[dates.length - 1] || null];
    };
    const [from, to] = range(games);
    const [refereesFrom, refereesTo] = range(named);
    return { ...summarize(games), from, to, referees, refereesFrom, refereesTo };
  });
