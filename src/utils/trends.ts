// Shared by the server and the browser: everything here is counted from finished matches.
import type {
  CornerLine, DayPick, HistoryGame, MatchOdds, MatchRecord, MatchTrends, PickSelection, PickStatus, PlayerMetric, TeamMetric,
  TeamCounts, TrendCandidate, TrendOdds, TrendScope,
} from '../types/football';

import { footballArgument } from './argument';
import type { ClosingPrice } from './history';

export const TEAM_METRICS: { id: TeamMetric; label: string }[] = [
  { id: 'goals', label: 'Goles' },
  { id: 'shots', label: 'Remates' },
  { id: 'shotsOnTarget', label: 'A puerta' },
  { id: 'corners', label: 'Córners' },
  { id: 'cards', label: 'Amarillas' },
  { id: 'fouls', label: 'Faltas' },
];

export const PLAYER_METRICS: { id: PlayerMetric; label: string }[] = [
  { id: 'shots', label: 'Remates' },
  { id: 'shotsOnTarget', label: 'A puerta' },
  { id: 'goals', label: 'Goles' },
  { id: 'assists', label: 'Asistencias' },
  { id: 'cards', label: 'Tarjetas' },
  { id: 'fouls', label: 'Faltas cometidas' },
  { id: 'foulsSuffered', label: 'Faltas recibidas' },
];

export const NOUN: Record<TeamMetric | PlayerMetric, string> = {
  goals: 'goles', shots: 'remates', shotsOnTarget: 'remates a puerta', corners: 'córners', cards: 'amarillas',
  fouls: 'faltas cometidas', assists: 'asistencias', foulsSuffered: 'faltas recibidas',
};

export interface Tally {
  hits: number;
  games: number;
}

export const percent = (t: Tally): number | null => (t.games ? Math.round((t.hits / t.games) * 100) : null);
/** Share of wins an odd needs just to break even. */
export const neededPercent = (odd: number): number => Math.round(100 / odd);

export const sum = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a + b);

/** A value equal to the line is a push, so it is not counted. */
export function tally(values: (number | null)[], line: number, side: 'over' | 'under'): Tally {
  const decided = values.filter((v): v is number => v !== null && v !== line);
  return { hits: decided.filter((v) => (side === 'over' ? v > line : v < line)).length, games: decided.length };
}

export function average(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export const recent = <G extends { h2hOnly: boolean }>(games: G[], count: number): G[] =>
  games.filter((g) => !g.h2hOnly).slice(0, count);

export type Perspective = 'total' | 'own' | 'against';
export const valueOf = (g: HistoryGame, metric: TeamMetric, view: Perspective): number | null =>
  view === 'total' ? sum(g.own[metric], g.against[metric]) : g[view][metric];

/** What each team's history says about a market: a team's own numbers and what its rival usually concedes. */
export const viewsFor = (scope: TrendScope): { home: Perspective; away: Perspective } =>
  scope === 'match' ? { home: 'total', away: 'total' } : scope === 'home' ? { home: 'own', away: 'against' } : { home: 'against', away: 'own' };

/** Both histories together, counting only once a match they played against each other. */
export function pooledValues<G extends { id: string }>(
  home: G[], away: G[], pick: (g: G, side: 'home' | 'away') => number | null
): (number | null)[] {
  const seen = new Set(home.map((g) => g.id));
  return [...home.map((g) => pick(g, 'home')), ...away.filter((g) => !seen.has(g.id)).map((g) => pick(g, 'away'))];
}

export const bothScored = (g: { own: TeamCounts; against: TeamCounts }): number | null =>
  g.own.goals === null || g.against.goals === null ? null : g.own.goals > 0 && g.against.goals > 0 ? 1 : 0;

export function pickLabel(s: PickSelection, homeName: string, awayName: string): string {
  if (s.kind === 'btts') return `Ambos anotan: ${s.side === 'yes' ? 'sí' : 'no'}`;
  if (s.kind === 'player') {
    const noun = s.metric === 'cards' ? 'tarjetas' : NOUN[s.metric];
    return `${s.playerName}: más de ${s.line} ${noun}`;
  }
  const team = s.scope === 'match' ? '' : `${s.scope === 'home' ? homeName : awayName}: `;
  const text = `${s.side === 'over' ? 'más' : 'menos'} de ${s.line} ${NOUN[s.metric]}`;
  return team ? team + text : text[0].toUpperCase() + text.slice(1);
}

/** The bookmaker lines, plus the main goals line that arrives with the match odds. */
export function withGoalLine(odds: TrendOdds | null, match: Pick<MatchOdds, 'totalLine' | 'totalOver' | 'totalUnder'>): TrendOdds {
  const base: TrendOdds = odds || {
    btts: null,
    goals: { match: [], home: [], away: [] },
    corners: { match: [], home: [], away: [] },
    players: [],
  };
  const { totalLine, totalOver, totalUnder } = match;
  const main: CornerLine[] =
    totalLine && totalOver && totalUnder ? [{ line: totalLine, over: totalOver, under: totalUnder }] : [];
  return { ...base, goals: { ...base.goals, match: main } };
}

export const publishedLines = (odds: TrendOdds, metric: TeamMetric, scope: TrendScope): CornerLine[] =>
  metric === 'goals' || metric === 'corners' ? odds[metric][scope] : [];

const known = (values: (number | null)[]) => values.filter((v): v is number => v !== null);
const GAMES_PER_TEAM = 10;
const MIN_GAMES = 10;
const MIN_PLAYER_GAMES = 6;
export const MIN_ODD = 1.3; // below this almost anything hits
export const MAX_ODD = 4;
const PRIOR = 10; // the odd counts as much as ten matches

export const scoreOf = (t: Tally, odd: number): number => (t.hits + PRIOR / odd) / (t.games + PRIOR) - 1 / odd;

/** Every market with a clear record, best first. Those with a published odd come before the rest. */
export function buildCandidates(
  trends: MatchTrends, matchOdds: Pick<MatchOdds, 'totalLine' | 'totalOver' | 'totalUnder'>, homeName: string, awayName: string,
  /** Every line with an odd, instead of only the best one of each market. */
  everyLine = false
): TrendCandidate[] {
  const home = recent(trends.home, GAMES_PER_TEAM);
  const away = recent(trends.away, GAMES_PER_TEAM);
  const odds = withGoalLine(trends.odds, matchOdds);
  const found: TrendCandidate[] = [];

  const add = (selection: PickSelection, t: Tally, parts: TrendCandidate['parts'], avg: number | null, odd: number | null, otherOdd: number | null = null) => {
    if (avg === null || t.games === 0) return;
    found.push({
      id: `c${found.length + 1}`,
      selection,
      label: pickLabel(selection, homeName, awayName),
      hits: t.hits,
      games: t.games,
      parts: parts.filter((p) => p.games > 0),
      average: Math.round(avg * 10) / 10,
      odd,
      otherOdd,
      score: odd ? scoreOf(t, odd) : null,
    });
  };

  for (const { id: metric } of TEAM_METRICS) {
    for (const scope of ['match', 'home', 'away'] as TrendScope[]) {
      const views = viewsFor(scope);
      const homeValues = home.map((g) => valueOf(g, metric, views.home));
      const awayValues = away.map((g) => valueOf(g, metric, views.away));
      const all = pooledValues(home, away, (g, side) => valueOf(g, metric, views[side]));
      const avg = average(all);
      if (avg === null) continue;
      const lines = publishedLines(odds, metric, scope);
      for (const side of ['over', 'under'] as const) {
        const build = (line: number, odd: number | null, otherOdd: number | null = null) => ({ line, odd, otherOdd, t: tally(all, line, side) });
        const options = lines.length
          ? lines
              .map((l) => build(l.line, l[side], l[side === 'over' ? 'under' : 'over']))
              .filter((o) => o.t.games >= MIN_GAMES && o.odd! >= MIN_ODD && o.odd! <= MAX_ODD)
              .sort((a, b) => scoreOf(b.t, b.odd!) - scoreOf(a.t, a.odd!))
          : // No odds: the line closest to the average that still came in at least 7 times out of 10
            scope !== 'match'
            ? []
            : Array.from({ length: Math.ceil(avg) + 1 }, (_, i) => (side === 'over' ? Math.floor(avg) - i : Math.ceil(avg) + i) + 0.5)
                .filter((line) => line > 0)
                .map((line) => build(line, null))
                .filter((o) => o.t.games >= MIN_GAMES && o.t.hits / o.t.games >= 0.7);
        for (const best of everyLine ? options : options.slice(0, 1)) add({ kind: 'total', metric, scope, side, line: best.line }, best.t, [
          { label: homeName, ...tally(homeValues, best.line, side), values: known(homeValues) },
          { label: awayName, ...tally(awayValues, best.line, side), values: known(awayValues) },
        ], avg, best.odd, best.otherOdd);
      }
    }
  }

  const btts = pooledValues(home, away, bothScored);
  for (const side of ['yes', 'no'] as const) {
    const odd = odds.btts?.[side] ?? null;
    const dir = side === 'yes' ? 'over' : 'under';
    const t = tally(btts, 0.5, dir);
    if (!odd || t.games < MIN_GAMES) continue;
    add({ kind: 'btts', side }, t, [
      { label: homeName, ...tally(home.map(bothScored), 0.5, dir), values: known(home.map(bothScored)) },
      { label: awayName, ...tally(away.map(bothScored), 0.5, dir), values: known(away.map(bothScored)) },
    ], average(btts), odd, odds.btts?.[side === 'yes' ? 'no' : 'yes'] ?? null);
  }

  for (const [team, games] of [[homeName, home], [awayName, away]] as const) {
    const bestByPlayer = new Map<string, () => void>();
    const bestScore = new Map<string, number>();
    for (const o of odds.players) {
      if (o.odd < MIN_ODD || o.odd > MAX_ODD) continue;
      const played = games.flatMap((g) => g.players.filter((p) => p.id === o.playerId));
      const values = played.map((p) => p.stats[o.metric]);
      const t = tally(values, o.line, 'over');
      if (t.games < MIN_PLAYER_GAMES) continue;
      const key = `${o.playerId}_${o.metric}${everyLine ? `_${o.line}` : ''}`;
      const score = scoreOf(t, o.odd);
      if (score <= (bestScore.get(key) ?? -Infinity)) continue;
      bestScore.set(key, score);
      const selection: PickSelection = { kind: 'player', metric: o.metric, playerId: o.playerId, playerName: played[0].name, line: o.line };
      bestByPlayer.set(key, () => add(selection, t, [{ label: `${played[0].name} (${team})`, ...t, values: known(values) }], average(values), o.odd));
    }
    bestByPlayer.forEach((run) => run());
  }

  return found.sort((a, b) =>
    a.score !== null && b.score !== null
      ? b.score - a.score
      : a.score === null && b.score === null
        ? b.hits / b.games - a.hits / a.games
        : a.score === null ? 1 : -1
  );
}

export interface PickValue {
  value: number | null;
  line: number;
  side: 'over' | 'under';
}
type Side = Pick<MatchRecord['home'], 'stats' | 'players'>;

/** The figure a pick depends on. null when its player is not among those who played. */
export function pickValue(s: PickSelection, home: Side, away: Side): PickValue | null {
  if (s.kind === 'btts') return { value: bothScored({ own: home.stats, against: away.stats }), line: 0.5, side: s.side === 'yes' ? 'over' : 'under' };
  if (s.kind === 'player') {
    const player = [...home.players, ...away.players].find((p) => p.id === s.playerId);
    return player ? { value: player.stats[s.metric], line: s.line, side: 'over' } : null;
  }
  const [h, a] = [home.stats[s.metric], away.stats[s.metric]];
  return { value: s.scope === 'match' ? sum(h, a) : s.scope === 'home' ? h : a, line: s.line, side: s.side };
}

/** Result of a pick once the match is over; null when it cannot be decided with the published data. */
export function settlePick(s: PickSelection, m: MatchRecord): Exclude<PickStatus, 'PENDING'> | null {
  if (m.beyond90) return null;
  if (s.kind === 'player' && (!m.home.players.length || !m.away.players.length)) return null;
  const figure = pickValue(s, m.home, m.away);
  if (!figure) return 'VOID'; // did not play
  const { value, line, side } = figure;
  if (value === null) return null;
  if (value === line) return 'VOID';
  return (side === 'over' ? value > line : value < line) ? 'WON' : 'LOST';
}

/** It came in more often than not, and more often than its odd needs. */
export const isWorthShowing = (c: Pick<TrendCandidate, 'hits' | 'games' | 'score'>): boolean => c.hits / c.games >= 0.55 && (c.score === null || c.score > 0);

// How much the odd weighs against the record, in games. Measured on 479 finished matches (25 Nov to 30 Dec 2026): with 20
// the picks came in 8 to 10 points less than estimated, because the odd already knows about the recent record.
const ODD_WEIGHT = 100;
// To choose the picks the record counts more, so the list stays the same as before that correction
const CHOICE_WEIGHT = 20;
// Markets with a single side hide the bookmaker's margin; this is on the high side so they are not favoured
const HIDDEN_MARGIN = 1.08;

/** Chance of coming in: the record, pulled towards what the odd says once the bookmaker's margin is removed. */
export function estimateChance(t: { hits: number; games: number }, odd: number, otherOdd: number | null, weight = ODD_WEIGHT): number {
  const fair = 1 / odd / (otherOdd ? 1 / odd + 1 / otherOdd : HIDDEN_MARGIN);
  return (t.hits + weight * fair) / (t.games + weight);
}

const SAFETY = 1.03; // the estimate can be wrong
/** The lowest odd worth taking for an estimated chance, rounded up so that it never falls short. */
export const minimumOdd = (estimate: number): number => Math.ceil((SAFETY / estimate) * 100 - 1e-9) / 100;

/** How a market ranks among the others of its match. Not a chance to show: it trusts the record too much. */
export function rankOf(t: { hits: number; games: number }, odd: number, otherOdd: number | null): { chance: number; ev: number } | null {
  const chance = estimateChance(t, odd, otherOdd, CHOICE_WEIGHT);
  const ev = chance * odd - 1;
  return chance > MIN_CHOICE && ev > 0 ? { chance, ev } : null;
}

const MIN_DAY_GAMES = 8; // of each team or player
/** Picks of the day, football or NBA, must rank above this. */
const MIN_CHOICE = 0.6;
/** And the ones offered as the most likely, than this. */
export const MIN_LIKELY = 0.7;

/** Best market of a match by value and by chance, among those whose record beats what the odd asks. */
export function bestOfMatch(
  matchId: string, trends: MatchTrends, odds: Pick<MatchOdds, 'totalLine' | 'totalOver' | 'totalUnder'>, homeName: string, awayName: string,
  awayId: string
): { value: DayPick; likely: DayPick | null } | null {
  const picks = buildCandidates(trends, odds, homeName, awayName, true).flatMap((c) => {
    // Both teams need a record of their own: a full one must not hide an empty one
    if (!c.odd || c.parts.length === 0 || c.parts.some((p) => p.games < MIN_DAY_GAMES)) return [];
    const rank = rankOf(c, c.odd, c.otherOdd ?? null);
    return rank ? [{ c, rank, estimate: estimateChance(c, c.odd, c.otherOdd ?? null) }] : [];
  });
  if (picks.length === 0) return null;
  const top = (key: 'ev' | 'chance') => picks.reduce((a, b) => (b.rank[key] > a.rank[key] ? b : a));
  const toPick = ({ c, estimate }: (typeof picks)[number]): DayPick => ({
    ...c, matchId, estimate, ev: estimate * c.odd! - 1, argument: footballArgument(trends, c, homeName, awayName, awayId),
  });
  const likely = top('chance');
  return { value: toPick(top('ev')), likely: likely.rank.chance > MIN_LIKELY ? toPick(likely) : null };
}

/** What the bookmaker asks now for a pick: its same line or, when it is no longer offered, the most even one. */
export function currentPrice(s: PickSelection, odds: TrendOdds): ClosingPrice | null {
  if (s.kind === 'btts') return odds.btts ? { line: null, odd: odds.btts[s.side] } : null;
  if (s.kind === 'player') {
    const same = odds.players.find((p) => p.playerId === s.playerId && p.metric === s.metric && p.line === s.line);
    return same ? { line: same.line, odd: same.odd } : null;
  }
  const lines = publishedLines(odds, s.metric, s.scope);
  const even = [...lines].sort((a, b) => Math.abs(a.over - a.under) - Math.abs(b.over - b.under))[0];
  const line = lines.find((l) => l.line === s.line) ?? even;
  return line ? { line: line.line, odd: line[s.side] } : null;
}
