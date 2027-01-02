// Shared by the server and the browser. Every sentence and figure comes from published data.
import type {
  NbaCandidate, NbaCounts, NbaDayPick, NbaGame, NbaGameData, NbaHistoryGame, NbaMetric, NbaPlayerLine, NbaRecord, NbaSelection,
  Verdict, VerdictOption,
} from '../types/nba';
import type { PickStatus } from '../types/football';
import { nbaArgument } from './argument';
import type { ClosingPrice } from './history';
import { average, estimateChance, isWorthShowing, MAX_ODD, MIN_LIKELY, MIN_ODD, neededPercent, percent, pooledValues, rankOf, recent, scoreOf, sum, tally, type PickValue } from './trends';

export const NBA_TEAM_METRICS: { id: NbaMetric; label: string }[] = [
  { id: 'points', label: 'Puntos' },
  { id: 'rebounds', label: 'Rebotes' },
  { id: 'assists', label: 'Asistencias' },
  { id: 'threes', label: 'Triples' },
  { id: 'steals', label: 'Robos' },
  { id: 'blocks', label: 'Tapones' },
  { id: 'turnovers', label: 'Pérdidas' },
];

export const NBA_PLAYER_METRICS: { id: NbaMetric; label: string }[] = [
  ...NBA_TEAM_METRICS.slice(0, 4),
  { id: 'pra', label: 'Pts + Reb + Ast' },
  { id: 'pr', label: 'Pts + Reb' },
  { id: 'pa', label: 'Pts + Ast' },
  { id: 'ra', label: 'Reb + Ast' },
  ...NBA_TEAM_METRICS.slice(4, 6),
  { id: 'sb', label: 'Robos + Tapones' },
  { id: 'shotsTried', label: 'Tiros intentados' },
  { id: 'threesTried', label: 'Triples intentados' },
  { id: 'freeThrowsTried', label: 'Tiros libres intentados' },
  NBA_TEAM_METRICS[6],
];

export const NBA_NOUN: Record<NbaMetric, string> = {
  points: 'puntos', rebounds: 'rebotes', assists: 'asistencias', threes: 'triples', steals: 'robos', blocks: 'tapones',
  turnovers: 'pérdidas', pra: 'puntos + rebotes + asistencias', pr: 'puntos + rebotes', pa: 'puntos + asistencias',
  ra: 'rebotes + asistencias', sb: 'robos + tapones',
  shotsTried: 'tiros intentados', threesTried: 'triples intentados', freeThrowsTried: 'tiros libres intentados',
};

const COMBOS: Partial<Record<NbaMetric, (keyof NbaCounts)[]>> = {
  pra: ['points', 'rebounds', 'assists'], pr: ['points', 'rebounds'], pa: ['points', 'assists'], ra: ['rebounds', 'assists'],
  sb: ['steals', 'blocks'],
};

export function countOf(stats: NbaCounts, metric: NbaMetric): number | null {
  const parts = (COMBOS[metric] || [metric as keyof NbaCounts]).map((k) => stats[k]);
  return parts.some((v) => v === null) ? null : parts.reduce<number>((a, b) => a + b!, 0);
}

export type NbaView = 'total' | 'own' | 'against';
export function nbaValue(g: NbaHistoryGame, metric: NbaMetric, view: NbaView): number | null {
  const [own, against] = [countOf(g.own, metric), countOf(g.against, metric)];
  return view === 'own' ? own : view === 'against' ? against : own === null || against === null ? null : own + against;
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const one = (v: number) => Math.round(v * 10) / 10;
export const NBA_SAMPLE = 10;

export function nbaLabel(s: NbaSelection, homeName: string, awayName: string): string {
  if (s.market === 'winner') return `Gana ${s.side === 'home' ? homeName : awayName}`;
  if (s.market === 'handicap') return `${s.side === 'home' ? homeName : awayName} ${signed(s.line)}`;
  const text = `${s.side === 'over' ? 'más' : 'menos'} de ${s.line} ${NBA_NOUN[s.metric]}`;
  if (s.market === 'player') return `${s.playerName}: ${text}`;
  return s.scope === 'match' ? text[0].toUpperCase() + text.slice(1) : `${s.scope === 'home' ? homeName : awayName}: ${text}`;
}

type Side = Pick<NbaRecord['home'], 'stats' | 'players'>;

/** The figure a pick depends on. null when its player is not among those who played. */
export function nbaPickValue(s: NbaSelection, home: Side, away: Side): PickValue | null {
  if (s.market === 'winner' || s.market === 'handicap') {
    const [h, a] = [home.stats.points, away.stats.points];
    const margin = h === null || a === null ? null : s.side === 'home' ? h - a : a - h;
    return { value: margin, line: s.market === 'winner' ? 0 : -s.line, side: 'over' };
  }
  if (s.market === 'player') {
    const player = [...home.players, ...away.players].find((p) => p.id === s.playerId);
    return player ? { value: countOf(player.stats, s.metric), line: s.line, side: s.side } : null;
  }
  const [h, a] = [countOf(home.stats, s.metric), countOf(away.stats, s.metric)];
  return { value: s.scope === 'home' ? h : s.scope === 'away' ? a : sum(h, a), line: s.line, side: s.side };
}

export function settleNba(s: NbaSelection, r: NbaRecord): Exclude<PickStatus, 'PENDING'> | null {
  if (s.market === 'player' && (!r.home.players.length || !r.away.players.length)) return null;
  const figure = nbaPickValue(s, r.home, r.away);
  if (!figure) return 'VOID'; // did not play
  const { value, line, side } = figure;
  return value === null ? null : value === line ? 'VOID' : value > line === (side === 'over') ? 'WON' : 'LOST';
}

/** Points of the home side minus the away side, seen from both histories. */
const margins = (home: NbaHistoryGame[], away: NbaHistoryGame[]) => {
  const margin = (g: NbaHistoryGame) =>
    g.own.points === null || g.against.points === null ? null : g.own.points - g.against.points;
  return {
    home: home.map(margin),
    away: away.map(margin),
    all: pooledValues(home, away, (g, side) => {
      const m = margin(g);
      return m === null ? null : side === 'home' ? m : -m;
    }),
  };
};

/** Bookmaker's opinion of the winner without its margin. */
export function winnerOdds(odds: NbaGame['odds']): { home: number; away: number } | null {
  if (!odds.home || !odds.away) return null;
  const [h, a] = [1 / odds.home, 1 / odds.away];
  const home = Math.round((h / (h + a)) * 100);
  return { home, away: 100 - home };
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
export const playedDayBefore = (games: NbaHistoryGame[], startsAt: string) => {
  const last = games.find((g) => !g.h2hOnly);
  return Boolean(last) && (Date.parse(dayOf(startsAt)) - Date.parse(dayOf(last!.date))) / 86400000 === 1;
};

/** Average points per game of each side: what it scores and what its rival usually allows. */
export function expectedScore(data: NbaGameData): { home: number; away: number } | null {
  const [home, away] = [recent(data.home, NBA_SAMPLE), recent(data.away, NBA_SAMPLE)];
  const avg = (games: NbaHistoryGame[], view: NbaView) => average(games.map((g) => nbaValue(g, 'points', view)));
  const [hs, ha, as, aa] = [avg(home, 'own'), avg(home, 'against'), avg(away, 'own'), avg(away, 'against')];
  return hs === null || ha === null || as === null || aa === null ? null : { home: one((hs + aa) / 2), away: one((as + ha) / 2) };
}

/** Winner, handicap and total of a game, with the facts on each side. */
export function buildVerdicts(data: NbaGameData): Verdict[] {
  const { game } = data;
  const [home, away] = [recent(data.home, NBA_SAMPLE), recent(data.away, NBA_SAMPLE)];
  if (home.length === 0 || away.length === 0) return [];
  const [hn, an] = [game.home.name, game.away.name];
  const m = margins(home, away);
  const found: Verdict[] = [];

  const add = (id: Verdict['id'], title: string, options: VerdictOption[], facts: Verdict['facts']) => {
    const votes = (o: VerdictOption) => facts.filter((f) => f.favors === o.id).length;
    const [a, b] = options;
    // On a tie, the shorter odd
    const lean = votes(a) !== votes(b) ? (votes(a) > votes(b) ? a : b) : (a.odd ?? 9) <= (b.odd ?? 9) ? a : b;
    found.push({ id, title, options, facts, lean: lean.id });
  };
  const option = (id: VerdictOption['id'], selection: NbaSelection, odd: number | null, values: (number | null)[], line: number, over: boolean) => ({
    id, selection, odd, label: nbaLabel(selection, hn, an), ...tally(values, line, over ? 'over' : 'under'),
  });
  const better = (h: number, a: number) => (h === a ? null : h > a ? 'home' as const : 'away' as const);

  // ---- Winner ----
  const facts: Verdict['facts'] = [];
  const market = winnerOdds(game.odds);
  if (market) facts.push({ text: `Las cuotas le dan ${market.home}% a ${hn} y ${market.away}% a ${an}.`, favors: better(market.home, market.away) });
  if (data.predictor) {
    const p = data.predictor;
    facts.push({ text: `El modelo de ESPN le da ${p.home}% a ${hn} y ${p.away}% a ${an}.`, favors: better(p.home, p.away) });
  }
  const [hw, aw] = [tally(m.home, 0, 'over'), tally(m.away, 0, 'over')];
  if (hw.games && aw.games) {
    facts.push({
      text: `${hn} ganó ${hw.hits} de sus últimos ${hw.games}; ${an}, ${aw.hits} de ${aw.games}.`,
      favors: better(hw.hits / hw.games, aw.hits / aw.games),
    });
  }
  const [hm, am] = [average(m.home), average(m.away)];
  if (hm !== null && am !== null) {
    facts.push({ text: `Diferencia promedio de puntos: ${hn} ${signed(one(hm))}, ${an} ${signed(one(am))}.`, favors: better(one(hm), one(am)) });
  }
  const share = (record: string | null) => {
    const [w, l] = (record || '').split('-').map(Number);
    return w + l > 0 ? w / (w + l) : null;
  };
  const [hv, av] = [share(game.home.venueRecord), share(game.away.venueRecord)];
  if (hv !== null && av !== null) {
    facts.push({ text: `${hn} va ${game.home.venueRecord} en casa y ${an} ${game.away.venueRecord} fuera (ganados-perdidos).`, favors: better(hv, av) });
  }
  const [ht, at] = [playedDayBefore(data.home, game.startsAt), playedDayBefore(data.away, game.startsAt)];
  if (ht !== at) facts.push({ text: `${ht ? hn : an} jugó el día anterior y su rival no.`, favors: ht ? 'away' : 'home' });
  add('winner', 'Quién gana', [
    option('home', { kind: 'nba', market: 'winner', side: 'home' }, game.odds.home, m.all, 0, true),
    option('away', { kind: 'nba', market: 'winner', side: 'away' }, game.odds.away, m.all, 0, false),
  ], facts);

  // ---- Total ----
  const total = game.odds.total;
  if (total) {
    const totals = (games: NbaHistoryGame[]) => games.map((g) => nbaValue(g, 'points', 'total'));
    const all = pooledValues(home, away, (g) => nbaValue(g, 'points', 'total'));
    const side = (v: number) => (one(v) === total.line ? null : v > total.line ? 'over' as const : 'under' as const);
    const avg = average(all);
    const [ha, aa] = [average(totals(home)), average(totals(away))];
    const t: Verdict['facts'] = [];
    if (avg !== null) t.push({ text: `Los partidos de los dos equipos promedian ${one(avg)} puntos; la línea es ${total.line}.`, favors: side(avg) });
    if (ha !== null && aa !== null) {
      t.push({ text: `Por equipo: los de ${hn} promedian ${one(ha)} y los de ${an}, ${one(aa)}.`, favors: side(ha) === side(aa) ? side(ha) : null });
    }
    const over = tally(all, total.line, 'over');
    if (over.games) {
      t.push({
        text: `Más de ${total.line} se cumplió en ${over.hits} de ${over.games} partidos.`,
        favors: over.hits * 2 === over.games ? null : over.hits * 2 > over.games ? 'over' : 'under',
      });
    }
    const latest = average([...totals(home.slice(0, 5)), ...totals(away.slice(0, 5))]);
    if (latest !== null) t.push({ text: `En los 5 más recientes de cada uno el promedio es ${one(latest)}.`, favors: side(latest) });
    const meetings = data.home.filter((g) => g.opponentId === game.away.id);
    const h2h = average(totals(meetings));
    if (h2h !== null) {
      t.push({ text: `Entre ellos: ${one(h2h)} puntos de promedio en ${meetings.length} ${meetings.length === 1 ? 'partido' : 'partidos'}.`, favors: side(h2h) });
    }
    const pick = (s: 'over' | 'under') => ({ kind: 'nba', market: 'total', metric: 'points', scope: 'match', side: s, line: total.line }) as const;
    add('total', 'Total de puntos', [
      option('over', pick('over'), total.over, all, total.line, true),
      option('under', pick('under'), total.under, all, total.line, false),
    ], t);
  }

  // ---- Handicap ----
  const spread = game.odds.spread;
  if (spread) {
    const covers = (values: (number | null)[], line: number) => tally(values, -line, 'over');
    const [hc, ac] = [covers(m.home, spread.line), covers(m.away, -spread.line)];
    const s: Verdict['facts'] = [];
    const says = (name: string, line: number, c: { hits: number; games: number }, own: 'home' | 'away') => {
      if (!c.games) return;
      s.push({
        text: line < 0
          ? `${name} ganó por más de ${-line} en ${c.hits} de sus últimos ${c.games}.`
          : `${name} ganó o perdió por menos de ${line} en ${c.hits} de sus últimos ${c.games}.`,
        favors: c.hits * 2 === c.games ? null : c.hits * 2 > c.games ? own : own === 'home' ? 'away' : 'home',
      });
    };
    says(hn, spread.line, hc, 'home');
    says(an, -spread.line, ac, 'away');
    const score = expectedScore(data);
    if (score) {
      const gap = one(score.home - score.away);
      s.push({
        text: `Por promedios de anotados y recibidos el marcador sería ${hn} ${score.home} - ${an} ${score.away}.`,
        favors: gap + spread.line === 0 ? null : gap + spread.line > 0 ? 'home' : 'away',
      });
    }
    add('handicap', 'Hándicap', [
      option('home', { kind: 'nba', market: 'handicap', side: 'home', line: spread.line }, spread.home, m.all, -spread.line, true),
      option('away', { kind: 'nba', market: 'handicap', side: 'away', line: -spread.line }, spread.away, m.all, -spread.line, false),
    ], s);
  }
  return found;
}

const MIN_PLAYER_GAMES = 6;
const PROPS_SHOWN = 10;

interface FullProp extends NbaCandidate {
  playerId: string;
  playerName: string;
  values: number[];
  isDoubtful: boolean;
  /** Odd of the other side, null when it is not published. */
  otherOdd: number | null;
}

/** Every player market with enough games and a normal odd. */
function allProps(data: NbaGameData): FullProp[] {
  const found: FullProp[] = [];
  for (const side of ['home', 'away'] as const) {
    const games = recent(data[side], NBA_SAMPLE);
    const byPlayer = new Map<string, NbaPlayerLine[]>();
    for (const l of data.playerLines) byPlayer.set(l.playerId, [...(byPlayer.get(l.playerId) || []), l]);
    for (const [playerId, lines] of byPlayer) {
      const played = games.flatMap((g) => g.players.filter((p) => p.id === playerId));
      const injury = data.injuries?.find((i) => i.playerId === playerId);
      if (played.length < MIN_PLAYER_GAMES || injury?.isOut) continue;
      for (const l of lines) {
        const values = played.map((p) => countOf(p.stats, l.metric));
        const avg = average(values);
        if (avg === null) continue;
        for (const dir of ['over', 'under'] as const) {
          const odd = l[dir];
          if (!odd || odd < MIN_ODD || odd > MAX_ODD) continue;
          const t = tally(values, l.line, dir);
          if (t.games < MIN_PLAYER_GAMES) continue;
          const selection: NbaSelection = { kind: 'nba', market: 'player', metric: l.metric, playerId, playerName: played[0].name, side: dir, line: l.line };
          const above = percent(t)! - neededPercent(odd);
          const minutes = average(played.map((p) => p.minutes));
          const lately = average(played.slice(0, 3).map((p) => p.minutes));
          const risks = [
            injury && 'está en duda por lesión',
            minutes && lately !== null && lately < minutes * 0.8 && `en sus últimos 3 jugó ${one(lately)} minutos, contra ${one(minutes)} de promedio`,
            (dir === 'over' ? avg < l.line : avg > l.line) && `su promedio (${one(avg)}) queda del otro lado de la línea`,
            t.games < NBA_SAMPLE && `son pocos partidos (${t.games})`,
            above < 10 && 'el margen sobre la cuota es pequeño',
          ].filter(Boolean);
          const candidate: FullProp = {
            playerId, playerName: played[0].name, isDoubtful: Boolean(injury), otherOdd: l[dir === 'over' ? 'under' : 'over'],
            values: values.filter((v): v is number => v !== null),
            id: `${playerId}_${l.metric}_${dir}_${l.line}`,
            selection,
            label: nbaLabel(selection, '', ''),
            team: data.game[side].name,
            ...t,
            average: one(avg),
            odd,
            score: scoreOf(t, odd),
            reason: `Promedia ${one(avg)}${minutes ? ` en ${one(minutes)} minutos` : ''}; se cumplió ${above} puntos por encima de lo que pide la cuota.`,
            risk: risks.length ? `${risks.join('; ')}.` : '',
          };
          if (isWorthShowing(candidate)) found.push(candidate);
        }
      }
    }
  }
  return found;
}

/** Player markets whose record is above what their odd needs, one per player, best first. */
export function buildProps(data: NbaGameData): NbaCandidate[] {
  const best = new Map<string, FullProp>();
  for (const c of allProps(data)) if (c.score! > (best.get(c.playerId)?.score ?? -Infinity)) best.set(c.playerId, c);
  return [...best.values()]
    .sort((a, b) => b.score! - a.score!)
    .slice(0, PROPS_SHOWN)
    .map(({ playerId, playerName, values, isDoubtful, otherOdd, ...c }) => c);
}

const MIN_DAY_GAMES = 8;

/**
 * Best market of a game by value and by chance, among those whose record beats what the odd asks.
 * Winner and handicap are left out: past results do not tell how strong the rivals were, and that would invent value.
 */
export function bestOfGame(data: NbaGameData): { value: NbaDayPick; likely: NbaDayPick | null } | null {
  const picks: { c: NbaDayPick; otherOdd: number | null; rank: { chance: number; ev: number } }[] = [];
  const add = (c: Omit<NbaDayPick, 'estimate' | 'ev' | 'gameId'>, otherOdd: number | null) => {
    if (c.games < MIN_DAY_GAMES || !c.odd) return;
    const rank = rankOf(c, c.odd, otherOdd);
    const estimate = estimateChance(c, c.odd, otherOdd);
    if (rank) picks.push({ c: { ...c, gameId: data.game.id, estimate, ev: estimate * c.odd - 1 }, otherOdd, rank });
  };
  for (const { playerId, playerName, values, isDoubtful, otherOdd, score, average: avg, ...c } of allProps(data)) {
    if (!isDoubtful) add({ ...c, parts: [{ label: playerName, values }] }, otherOdd);
  }
  const total = buildVerdicts(data).find((v) => v.id === 'total');
  if (total) {
    const parts = (['home', 'away'] as const).map((side) => ({
      label: data.game[side].name,
      values: recent(data[side], NBA_SAMPLE).map((g) => nbaValue(g, 'points', 'total')).filter((v): v is number => v !== null),
    }));
    total.options.forEach((o, i) => add({ ...o, team: '', reason: total.facts[0]?.text || '', risk: '', parts }, total.options[1 - i].odd));
  }
  if (picks.length === 0) return null;
  const top = (key: 'ev' | 'chance') => picks.reduce((a, b) => (b.rank[key] > a.rank[key] ? b : a));
  const toPick = ({ c, otherOdd }: (typeof picks)[number]): NbaDayPick => ({ ...c, argument: nbaArgument(data, c, otherOdd) });
  const likely = top('chance');
  return { value: toPick(top('ev')), likely: likely.rank.chance > MIN_LIKELY ? toPick(likely) : null };
}

/** What the bookmaker asks now for a pick: its same line or, when it is no longer offered, the most even one. */
export function currentNbaPrice(s: NbaSelection, data: NbaGameData): ClosingPrice | null {
  if (s.market !== 'player' && s.market !== 'total') return null;
  const total = data.game.odds.total;
  const lines = s.market === 'player' ? data.playerLines.filter((l) => l.playerId === s.playerId && l.metric === s.metric) : total && s.scope === 'match' ? [total] : [];
  const even = lines.filter((l) => l.under !== null).sort((a, b) => Math.abs(a.over - a.under!) - Math.abs(b.over - b.under!))[0];
  const line = lines.find((l) => l.line === s.line && l[s.side]) ?? even;
  return line?.[s.side] ? { line: line.line, odd: line[s.side]! } : null;
}
