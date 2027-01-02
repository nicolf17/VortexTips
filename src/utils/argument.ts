// The case for a pick of the day. Shared by the server and the browser. Every sentence is counted from published data:
// what points the same way as the pick is a reason, and what points the other way is always said too.
import type { HistoryGame, MatchTrends, PickArgument, PlayerMetric, TeamMetric, TrendCandidate } from '../types/football';
import type { NbaCandidate, NbaGameData, NbaHistoryGame, NbaSelection } from '../types/nba';
import { countOf, NBA_NOUN, NBA_SAMPLE, nbaValue, playedDayBefore } from './nba';
import { average, bothScored, estimateChance, neededPercent, NOUN, percent, recent, tally, valueOf, viewsFor, type Tally } from './trends';

type Dir = 'over' | 'under';
const LATEST = 5;
const MIN_SPLIT = 3; // fewer games at home or away say nothing
const one = (v: number) => Math.round(v * 10) / 10;
const list = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`);

/** "22 o más puntos" for over 21.5. */
const target = (line: number, side: Dir, noun: string) =>
  side === 'under' && line === 0.5 ? `0 ${noun}` : Number.isInteger(line) ? `${side === 'over' ? 'más' : 'menos'} de ${line} ${noun}` : side === 'over' ? `${Math.ceil(line)} o más ${noun}` : `${Math.floor(line)} o menos ${noun}`;

/** Sorts each fact into reasons or objections. A fact that favours neither side is left out. */
function facts() {
  const reasons: string[] = [];
  const against: string[] = [];
  return {
    reasons, against,
    say: (helps: boolean | null, text: string) => void (helps === null || (helps ? reasons : against).push(text)),
  };
}
const isPast = (value: number, line: number, side: Dir): boolean | null => (one(value) === line ? null : value > line === (side === 'over'));
/** Clearly often, clearly seldom, or neither. */
const isOften = (t: Tally): boolean | null => (!t.games ? null : t.hits / t.games >= 0.6 ? true : t.hits / t.games <= 0.4 ? false : null);

type Row = PickArgument['latest'][number];
const latestOf = <G extends { opponent: string }>(title: string, games: G[], value: (g: G) => number | null, line: number, side: Dir, isYesNo = false): Row => ({
  title,
  games: games.slice(0, LATEST).flatMap((g) => {
    const v = value(g);
    return v === null ? [] : [{ rival: g.opponent, value: isYesNo ? (v ? 'sí' : 'no') : String(v), isHit: v === line ? null : v > line === (side === 'over') }];
  }),
});

function closing(c: Tally & { odd: number | null }, otherOdd: number | null): string {
  if (!c.odd) return '';
  const estimate = estimateChance(c, c.odd, otherOdd);
  return `La cuota ${c.odd.toFixed(2)} necesita acertar el ${neededPercent(c.odd)}% de las veces: se cumplió en el ${percent(c)}% y, contando también lo que dice la casa, el estimado es ${Math.round(estimate * 100)}%${estimate * c.odd < 1 ? ', algo menos de lo que pide' : ''}.`;
}

// ---- NBA ----
const IMPORTANT_POINTS = 12;

/** Players of a team who are out or doubtful and who were scoring in its recent games. */
function absences(data: NbaGameData, side: 'home' | 'away', exceptId = '') {
  const games = recent(data[side], NBA_SAMPLE);
  return (data.injuries || []).flatMap((i) => {
    if (i.playerId === exceptId || i.teamId !== data.game[side].id) return [];
    const points = average(games.flatMap((g) => g.players.filter((p) => p.id === i.playerId).map((p) => p.stats.points)));
    return points !== null && points >= IMPORTANT_POINTS ? [{ ...i, points: one(points) }] : [];
  });
}

function playerArgument(data: NbaGameData, c: NbaDayCandidate, s: Extract<NbaSelection, { market: 'player' }>, otherOdd: number | null): PickArgument {
  const side = c.team === data.game.home.name ? 'home' : 'away';
  const other = side === 'home' ? 'away' : 'home';
  const [team, rival] = [data.game[side], data.game[other]];
  const noun = NBA_NOUN[s.metric];
  const own = (g: NbaHistoryGame) => g.players.find((p) => p.id === s.playerId);
  const count = (g: NbaHistoryGame) => { const p = own(g); return p ? countOf(p.stats, s.metric) : null; };
  const played = recent(data[side], NBA_SAMPLE).filter((g) => count(g) !== null);
  const mean = (games: NbaHistoryGame[]) => average(games.map(count));
  const avg = mean(played)!;
  const f = facts();

  const lately = tally(played.slice(0, LATEST).map(count), s.line, s.side);
  f.say(isOften(lately), `Se cumplió en ${lately.hits} de sus últimos ${lately.games}, con ${one(mean(played.slice(0, LATEST))!)} ${noun} de promedio.`);
  f.say(isPast(avg, s.line, s.side) === false ? false : null, `Su promedio de ${one(avg)} queda del otro lado de la línea.`);

  // The even line is what the bookmaker expects of the player
  const main = data.playerLines
    .filter((l) => l.playerId === s.playerId && l.metric === s.metric && l.under !== null)
    .sort((a, b) => Math.abs(a.over - a.under!) - Math.abs(b.over - b.under!))[0];
  if (main && main.line !== s.line) {
    f.say(main.line > s.line === (s.side === 'over'), `La casa pone su línea más pareja en ${main.line}; aquí se piden ${target(s.line, s.side, noun)}.`);
  }

  for (const a of absences(data, side, s.playerId)) {
    const without = played.filter((g) => !g.players.some((p) => p.id === a.playerId));
    const alone = without.length >= 2 ? mean(without) : null;
    const status = `${a.name} (${a.points} puntos por partido) ${a.isOut ? 'es baja' : 'está en duda'}`;
    if (alone !== null) f.say(isPast(alone, s.line, s.side), `${status}: en los ${without.length} partidos sin ese jugador, ${s.playerName} promedió ${one(alone)} ${noun}.`);
    else f.say(s.side === 'over', `${status}, así que ${s.playerName} puede tener más peso en el ataque.`);
  }

  const teamAvg = average(recent(data[side], NBA_SAMPLE).map((g) => nbaValue(g, s.metric, 'own')));
  const allowed = average(recent(data[other], NBA_SAMPLE).map((g) => nbaValue(g, s.metric, 'against')));
  if (teamAvg && allowed && Math.abs(allowed / teamAvg - 1) >= 0.03) {
    f.say(allowed > teamAvg === (s.side === 'over'), `${rival.name} permite ${one(allowed)} ${noun} por partido, ${allowed > teamAvg ? 'más' : 'menos'} de los ${one(teamAvg)} que promedia ${team.name}.`);
  }

  const place = played.filter((g) => g.isHome === (side === 'home'));
  if (place.length >= MIN_SPLIT && place.length < played.length) {
    const v = mean(place)!;
    f.say(isPast(v, s.line, s.side), `${side === 'home' ? 'En casa' : 'Fuera de casa'} promedia ${one(v)} ${noun} (${place.length} partidos), y este lo juega ${side === 'home' ? 'en casa' : 'fuera'}.`);
  }
  for (const g of played.filter((x) => x.opponentId === rival.id).slice(0, 1)) {
    f.say(isPast(count(g)!, s.line, s.side), `En su partido más reciente contra ${rival.name} hizo ${count(g)} ${noun}.`);
  }

  const [tired, rivalTired] = [playedDayBefore(data[side], data.game.startsAt), playedDayBefore(data[other], data.game.startsAt)];
  if (tired) f.say(s.side === 'under', `${team.name} jugó el día anterior.`);
  else if (rivalTired) f.say(s.side === 'over' ? true : null, `${rival.name} jugó el día anterior y ${team.name} llega con más descanso.`);

  const minutes = average(played.map((g) => own(g)!.minutes));
  const recentMinutes = average(played.slice(0, 3).map((g) => own(g)!.minutes));
  if (minutes && recentMinutes) {
    if (recentMinutes < minutes * 0.85) f.say(s.side === 'under', `Está jugando menos: ${one(recentMinutes)} minutos en los últimos 3 partidos, contra ${one(minutes)} de promedio.`);
    else if (s.side === 'over' && minutes >= 28) f.say(true, `Juega muchos minutos: ${one(minutes)} por partido y ${one(recentMinutes)} en los últimos 3.`);
  }
  if (played.length < NBA_SAMPLE) f.against.push(`Solo jugó ${played.length} de los últimos ${NBA_SAMPLE} partidos de su equipo.`);

  const gap = one(Math.abs(avg - s.line));
  return {
    intro: `${s.playerName} promedia ${one(avg)} ${noun} en sus últimos ${played.length} partidos y aquí se piden ${target(s.line, s.side, noun)}.${
      isPast(avg, s.line, s.side) && gap >= 1 ? ` No necesita una actuación fuera de lo normal: su promedio le da ${gap} de margen sobre la línea.` : ''}`,
    latest: [latestOf('Sus últimos partidos', played, count, s.line, s.side)],
    reasons: f.reasons, against: f.against, closing: closing(c, otherOdd),
  };
}

type NbaDayCandidate = Pick<NbaCandidate, 'team' | 'hits' | 'games' | 'odd' | 'selection'>;

export function nbaArgument(data: NbaGameData, c: NbaDayCandidate, otherOdd: number | null): PickArgument | undefined {
  const s = c.selection;
  if (s.market === 'player') return playerArgument(data, c, s, otherOdd);
  if (s.market !== 'total') return undefined;
  const { game } = data;
  const total = (g: NbaHistoryGame) => nbaValue(g, s.metric, 'total');
  const [home, away] = [recent(data.home, NBA_SAMPLE), recent(data.away, NBA_SAMPLE)];
  const mean = (games: NbaHistoryGame[], view: 'total' | 'own' | 'against' = 'total') => average(games.map((g) => nbaValue(g, s.metric, view))) ?? 0;
  const f = facts();
  for (const [name, games] of [[game.home.name, home], [game.away.name, away]] as const) {
    const t = tally(games.map(total), s.line, s.side);
    f.say(isOften(t), `En los partidos de ${name} se cumplió ${t.hits} de ${t.games} veces, con ${one(mean(games))} puntos de promedio.`);
  }
  const lately = mean([...home.slice(0, LATEST), ...away.slice(0, LATEST)]);
  f.say(isPast(lately, s.line, s.side), `En los ${LATEST} más recientes de cada uno el promedio es ${one(lately)}.`);
  const [h, a] = [(mean(home, 'own') + mean(away, 'against')) / 2, (mean(away, 'own') + mean(home, 'against')) / 2];
  f.say(isPast(h + a, s.line, s.side), `Cruzando lo que anota cada uno con lo que recibe el otro saldría ${game.home.name} ${one(h)} - ${game.away.name} ${one(a)}: ${one(h + a)} puntos.`);
  const out = [...absences(data, 'home'), ...absences(data, 'away')].filter((i) => i.isOut);
  if (out.length) f.say(s.side === 'under', `Faltan anotadores: ${list(out.map((i) => `${i.name} (${i.points} por partido)`))}.`);
  const [ht, at] = [playedDayBefore(data.home, game.startsAt), playedDayBefore(data.away, game.startsAt)];
  if (ht && at) f.say(s.side === 'under', 'Los dos equipos jugaron el día anterior.');
  for (const g of home.filter((x) => x.opponentId === game.away.id && total(x) !== null).slice(0, 1)) {
    f.say(isPast(total(g)!, s.line, s.side), `Su partido más reciente entre ellos terminó con ${total(g)} puntos.`);
  }
  return {
    intro: `Los partidos de ${game.home.name} promedian ${one(mean(home))} puntos y los de ${game.away.name}, ${one(mean(away))}. La línea es ${s.line}.`,
    latest: [
      latestOf(`Totales de ${game.home.name}`, home, total, s.line, s.side), latestOf(`Totales de ${game.away.name}`, away, total, s.line, s.side),
    ],
    reasons: f.reasons, against: f.against, closing: closing(c, otherOdd),
  };
}

// ---- Football ----
/** What the rival allows, for the player markets where it matters. */
const ALLOWED: Partial<Record<PlayerMetric, [TeamMetric, 'own' | 'against', string]>> = {
  shots: ['shots', 'against', 'permite'], shotsOnTarget: ['shotsOnTarget', 'against', 'permite'], goals: ['goals', 'against', 'recibe'],
  foulsSuffered: ['fouls', 'own', 'comete'],
};

export function footballArgument(trends: MatchTrends, c: TrendCandidate, homeName: string, awayName: string, awayId: string): PickArgument {
  const s = c.selection;
  const [home, away] = [recent(trends.home, 10), recent(trends.away, 10)];
  const f = facts();
  const end = closing(c, c.otherOdd ?? null);

  if (s.kind === 'player') {
    const own = (g: HistoryGame) => g.players.find((p) => p.id === s.playerId);
    const count = (g: HistoryGame) => own(g)?.stats[s.metric] ?? null;
    const isHome = home.some((g) => own(g)); // the same order in which the market was counted
    const [games, rivalGames, team, rival] = isHome ? [home, away, homeName, awayName] : [away, home, awayName, homeName];
    const played = games.filter((g) => count(g) !== null);
    const mean = (list: HistoryGame[]) => average(list.map(count))!;
    const noun = NOUN[s.metric];
    const lately = tally(played.slice(0, LATEST).map(count), s.line, 'over');
    f.say(isOften(lately), `Se cumplió en ${lately.hits} de sus últimos ${lately.games}, con ${one(mean(played.slice(0, LATEST)))} ${noun} de promedio.`);
    const starts = played.filter((g) => own(g)!.starter).length;
    f.say(isOften({ hits: starts, games: played.length }), `Fue titular en ${starts} de los ${played.length} partidos que jugó.`);
    const rule = ALLOWED[s.metric];
    if (rule) {
      const [metric, view, verb] = rule;
      const allowed = average(rivalGames.map((g) => g[view][metric]));
      const usual = average(games.map((g) => g[view === 'own' ? 'against' : 'own'][metric]));
      if (allowed && usual && Math.abs(allowed / usual - 1) >= 0.05) {
        f.say(allowed > usual, `${rival} ${verb} ${one(allowed)} ${NOUN[metric].replace(' cometidas', '')} por partido, ${allowed > usual ? 'más' : 'menos'} de los ${one(usual)} habituales en los partidos de ${team}.`);
      }
    }
    const place = played.filter((g) => g.isHome === isHome);
    if (place.length >= MIN_SPLIT && place.length < played.length) {
      f.say(isPast(mean(place), s.line, 'over'), `${isHome ? 'En casa' : 'Fuera de casa'} promedia ${one(mean(place))} ${noun} (${place.length} partidos), y este lo juega ${isHome ? 'en casa' : 'fuera'}.`);
    }
    f.say(isPast(mean(played), s.line, 'over') === false ? false : null, `Su promedio de ${one(mean(played))} queda por debajo de la línea.`);
    if (played.length < games.length) f.against.push(`Solo jugó ${played.length} de los últimos ${games.length} partidos de ${team}.`);
    return {
      intro: `${s.playerName} promedia ${one(mean(played))} ${noun} en sus últimos ${played.length} partidos con ${team} y aquí se piden ${target(s.line, 'over', noun)}.`,
      latest: [latestOf('Sus últimos partidos', played, count, s.line, 'over')],
      reasons: f.reasons, against: f.against, closing: end,
    };
  }

  const isBtts = s.kind === 'btts';
  const [line, side]: [number, Dir] = s.kind === 'btts' ? [0.5, s.side === 'yes' ? 'over' : 'under'] : [s.line, s.side];
  const metric: TeamMetric = s.kind === 'btts' ? 'goals' : s.metric;
  const noun = NOUN[metric];
  const views = viewsFor(s.kind === 'btts' ? 'match' : s.scope);
  const teams = [
    { name: homeName, games: home, isHome: true, view: views.home }, { name: awayName, games: away, isHome: false, view: views.away },
  ];
  const value = (g: HistoryGame, view: typeof views.home) => (isBtts ? bothScored(g) : valueOf(g, metric, view));
  const verb = { total: 'suman', own: 'hace', against: 'permite' };
  const describe = (t: (typeof teams)[number], games: HistoryGame[]) => {
    const v = one(average(games.map((g) => value(g, t.view))) ?? 0);
    return t.view === 'total' ? `los partidos de ${t.name} suman ${v}` : `${t.name} ${verb[t.view]} ${v}`;
  };

  for (const t of teams) {
    const values = t.games.map((g) => value(g, t.view));
    const all = tally(values, line, side);
    const last = tally(values.slice(0, LATEST), line, side);
    f.say(isOften(all), `Con ${t.name} se cumplió en ${all.hits} de ${all.games} partidos, y en ${last.hits} de los últimos ${last.games}.`);
    const place = t.games.filter((g) => g.isHome === t.isHome && value(g, t.view) !== null);
    const split = tally(place.map((g) => value(g, t.view)), line, side);
    if (split.games >= MIN_SPLIT && split.games < all.games) {
      f.say(isOften(split), `${t.name} juega ${t.isHome ? 'en casa' : 'fuera'}: ahí se cumplió en ${split.hits} de ${split.games}.`);
    }
  }

  // Who scores and who concedes explains the goals better than the total alone
  if (metric === 'goals') {
    const scorers = s.kind === 'total' && s.scope !== 'match' ? teams.filter((t) => t.isHome === (s.scope === 'home')) : teams;
    for (const t of scorers) {
      const r = teams.find((x) => x !== t)!;
      const scored = tally(t.games.map((g) => g.own.goals), 0.5, 'over');
      const conceded = tally(r.games.map((g) => g.against.goals), 0.5, 'over');
      if (!scored.games || !conceded.games) continue;
      const both = isOften({ hits: scored.hits + conceded.hits, games: scored.games + conceded.games });
      f.say(both === null ? null : both === (side === 'over'), `${t.name} marcó en ${scored.hits} de ${scored.games} partidos y ${r.name} recibió gol en ${conceded.hits} de ${conceded.games}.`);
    }
  }
  for (const g of trends.home.filter((x) => x.opponentId === awayId && value(x, views.home) !== null).slice(0, 1)) {
    const v = value(g, views.home)!;
    f.say(isPast(v, line, side), isBtts
      ? `En su partido más reciente entre ellos ${v ? 'marcaron los dos' : 'no marcaron los dos'} (${homeName} ${g.own.goals} - ${g.against.goals} ${awayName}).`
      : `En su partido más reciente entre ellos la cifra fue ${v} ${noun}.`);
  }

  const goalsOf = (t: (typeof teams)[number], view: 'own' | 'against') => one(average(t.games.map((g) => g[view].goals)) ?? 0);
  const text = isBtts
    ? teams.map((t) => `${t.name} promedia ${goalsOf(t, 'own')} goles a favor y ${goalsOf(t, 'against')} en contra`).join('; ')
    : `${describe(teams[0], home)} ${noun} por partido y ${describe(teams[1], away)}`;
  return {
    intro: `${text[0].toUpperCase()}${text.slice(1)}. ${isBtts ? `Aquí se pide que ${side === 'over' ? 'marquen los dos' : 'al menos uno se quede sin marcar'}.` : `Aquí se piden ${target(line, side, noun)}.`}`,
    latest: teams.map((t) => latestOf(isBtts ? `¿Marcaron los dos? ${t.name}` : `${t.view === 'total' ? 'Partidos de' : t.view === 'own' ? 'Hizo' : 'Permitió'} ${t.name}`, t.games, (g) => value(g, t.view), line, side, isBtts)),
    reasons: f.reasons, against: f.against, closing: end,
  };
}
