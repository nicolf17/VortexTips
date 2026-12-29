import React, { useEffect, useMemo, useState } from 'react';
import { HistoryGame, Match, MatchTrends, PickSelection, PlayerMetric, TeamMetric, TrendScope } from '../types/football';
import type { LiveMatch } from '../types/live';
import { lineupText } from '../utils/live';
import { fetchMatchTrends } from '../services/api';
import { formatOdd, mainCornerLine, NOT_AVAILABLE } from '../utils/format';
import {
  average, bothScored, neededPercent, percent, Perspective, PLAYER_METRICS, pooledValues, publishedLines, tally,
  TEAM_METRICS, valueOf, viewsFor, withGoalLine,
} from '../utils/trends';
import { PicksStore } from '../utils/usePicks';
import { AiPicks } from './AiPicks';
import { SavePick } from './SavePick';
import { TrendChart } from './TrendChart';
import {
  Chips, countOptions, Dropdown, Heading, LineStepper, MarketSide, oneDecimal, otherVenue, select, tallyText, Venue, VENUES,
} from './TrendControls';

type Side = 'home' | 'away';
const COUNTS = countOptions([5, 10, 20]);

export const TrendsTab: React.FC<{ match: Match; store: PicksStore; live?: LiveMatch | null }> = ({ match, store, live }) => {
  const [trends, setTrends] = useState<MatchTrends | null>(null);
  const [error, setError] = useState<string>('');
  const [attempt, setAttempt] = useState<number>(0);
  const [subject, setSubject] = useState<'teams' | 'players'>('teams');

  useEffect(() => {
    let cancelled = false;
    setError('');
    fetchMatchTrends(match)
      .then((t) => !cancelled && setTrends(t))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [match.id, attempt]);

  if (error) {
    return (
      <div role="alert" className="bg-[#182337] rounded-xl p-5 border border-amber-600/50 space-y-3 text-sm text-slate-200">
        <p>{error}</p>
        <button type="button" onClick={() => setAttempt(attempt + 1)} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
          Reintentar
        </button>
      </div>
    );
  }
  if (!trends) {
    return (
      <p className="bg-[#182337] rounded-xl p-5 border border-slate-750 text-sm text-slate-300">
        Cargando los últimos partidos de los dos equipos. La primera vez tarda unos segundos...
      </p>
    );
  }

  const isUpcoming = match.status === 'SCHEDULED';
  return (
    <div className={isUpcoming ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start' : ''}>
      {isUpcoming && (
        <div className="min-w-0 lg:order-2">
          <AiPicks match={match} trends={trends} store={store} />
        </div>
      )}
      <div className="min-w-0 space-y-4">
        <div role="group" aria-label="Qué ver" className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0f1725]">
          {([['teams', 'Equipos'], ['players', 'Jugadores']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={subject === id}
              onClick={() => setSubject(id)}
              className={`py-2 rounded-lg text-sm font-bold cursor-pointer ${subject === id ? 'bg-[#0f2442] text-sky-100' : 'text-slate-400 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {subject === 'teams' ? (
          <TeamTrends match={match} trends={trends} store={store} />
        ) : (
          <PlayerTrends match={match} trends={trends} store={store} live={live} />
        )}
      </div>
    </div>
  );
};

interface SectionProps {
  match: Match;
  trends: MatchTrends;
  store: PicksStore;
}

const VIEW_TEXT: Record<Perspective, string> = { total: 'total del partido', own: 'a favor', against: 'en contra' };

const TeamTrends: React.FC<SectionProps> = ({ match, trends, store }) => {
  const [side, setSide] = useState<Side>('home');
  const [view, setView] = useState<Perspective>('total');
  const [count, setCount] = useState<string>('10');
  const [venue, setVenue] = useState<Venue>('all');
  const [metric, setMetric] = useState<TeamMetric>('goals');
  const [chosenLine, setChosenLine] = useState<number | null>(null);

  const other: Side = side === 'home' ? 'away' : 'home';
  const teams = { home: match.homeTeam, away: match.awayTeam };
  // What a team concedes belongs to the market of its rival
  const scope: TrendScope = view === 'total' ? 'match' : view === 'own' ? side : other;
  const views = viewsFor(scope);

  const games = useMemo(
    () => ({
      [side]: select(trends[side], venue, Number(count), teams[other].id),
      [other]: select(trends[other], otherVenue[venue], Number(count), teams[side].id),
    }) as Record<Side, HistoryGame[]>,
    [trends, side, venue, count]
  );

  const pooled = pooledValues(games.home, games.away, (g, s) => valueOf(g, metric, views[s]));
  const values = games[side].map((g) => valueOf(g, metric, view));
  const rivalValues = games[other].map((g) => valueOf(g, metric, views[other]));
  const odds = withGoalLine(trends.odds, match.odds);
  const lines = publishedLines(odds, metric, scope);
  const line = chosenLine ?? mainCornerLine(lines)?.line ?? Math.floor(average(pooled) ?? 0) + 0.5;
  const published = lines.find((l) => l.line === line);
  const metricLabel = TEAM_METRICS.find((m) => m.id === metric)!.label;
  const noun = metric === 'shotsOnTarget' ? 'remates a puerta' : metricLabel.toLowerCase();
  const hasData = values.some((v) => v !== null);
  const title = scope === 'match' ? noun : `${noun} de ${teams[scope].name}`;

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setChosenLine(null);
  };

  return (
    <>
      <section className="bg-[#121c2d] rounded-xl p-3 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Dropdown label="Equipo" value={side} onChange={reset(setSide)} options={[{ id: 'home', label: teams.home.name }, { id: 'away', label: teams.away.name }]} />
          <Dropdown
            label="Qué contar" value={view} onChange={reset(setView)}
            options={[{ id: 'total', label: 'Total del partido' }, { id: 'own', label: 'A favor' }, { id: 'against', label: 'En contra' }]}
          />
          <Dropdown label="Partidos" value={count} onChange={setCount} options={COUNTS} />
          <Dropdown label="Dónde jugó" value={venue} onChange={setVenue} options={VENUES} />
        </div>

        {!hasData ? (
          <p className="text-sm text-slate-300 py-10 text-center">
            {games[side].length === 0 ? 'No hay partidos con estas opciones.' : `${metricLabel} de estos partidos: ${NOT_AVAILABLE.toLowerCase()}.`}
          </p>
        ) : (
          <>
            <Heading title={`${teams[side].name}: ${noun}, ${VIEW_TEXT[view]}`} t={tally(values, line, 'over')} line={line} avg={average(values)} />
            <TrendChart line={line} valueLabel={noun} bars={games[side].map((game, i) => ({ game, value: values[i] }))} />
            <LineStepper line={line} onChange={setChosenLine}>
              {lines.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">Con cuota:</span>
                  <Chips label="Líneas con cuota" options={lines.map((l) => ({ id: l.line, label: String(l.line) }))} value={line} onChange={setChosenLine} />
                </div>
              )}
            </LineStepper>
          </>
        )}
        <div className="pt-4 border-t border-slate-750">
          <Chips label="Mercado" options={TEAM_METRICS} value={metric} onChange={reset(setMetric)} />
        </div>
      </section>

      {hasData && (
        <section className="space-y-2">
          <h4 className="font-bold text-white text-sm first-letter:uppercase">{title}: historial y cuota</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['over', 'under'] as const).map((dir) => {
              const t = tally(pooled, line, dir);
              const odd = published?.[dir] ?? null;
              const selection: PickSelection = { kind: 'total', metric, scope, side: dir, line };
              return (
                <MarketSide
                  key={dir}
                  title={`${dir === 'over' ? 'Más' : 'Menos'} de ${line}`}
                  t={t}
                  odd={odd}
                  rows={[
                    { label: `${teams[side].name} (${VIEW_TEXT[view]})`, t: tally(values, line, dir) },
                    { label: `${teams[other].name} (${VIEW_TEXT[views[other]]})`, t: tally(rivalValues, line, dir) },
                  ]}
                >
                  <SavePick key={`${metric}${scope}${dir}${line}`} match={match} selection={selection} tally={t} odd={odd} source="manual" store={store} />
                </MarketSide>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            “Necesita” es el porcentaje de aciertos con el que esa cuota no gana ni pierde.
            {venue === 'home' || venue === 'away' ? ` De ${teams[other].name} se cuentan los partidos ${venue === 'home' ? 'fuera' : 'en casa'}.` : ''}
            {lines.length > 0 && ' Cuotas de DraftKings (vía ESPN): compáralas con las de tu casa.'}
          </p>
        </section>
      )}

      {metric === 'goals' && view === 'total' && hasData && (
        <section className="space-y-2">
          <h4 className="font-bold text-white text-sm">Ambos equipos anotan</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['yes', 'no'] as const).map((answer) => {
              const dir = answer === 'yes' ? 'over' : 'under';
              const t = tally(pooledValues(games.home, games.away, bothScored), 0.5, dir);
              const odd = odds.btts?.[answer] ?? null;
              return (
                <MarketSide key={answer} title={answer === 'yes' ? 'Sí' : 'No'} t={t} odd={odd}>
                  <SavePick match={match} selection={{ kind: 'btts', side: answer }} tally={t} odd={odd} source="manual" store={store} />
                </MarketSide>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
};

const PLAYERS_LISTED = 10;

const PlayerTrends: React.FC<SectionProps & { live?: LiveMatch | null }> = ({ match, trends, store, live }) => {
  const [side, setSide] = useState<Side>('home');
  const [count, setCount] = useState<string>('10');
  const [venue, setVenue] = useState<Venue>('all');
  const [metric, setMetric] = useState<PlayerMetric>('shots');
  const [line, setLine] = useState<number>(0.5);
  const [chosenId, setChosenId] = useState<string>('');

  const teams = { home: match.homeTeam, away: match.awayTeam };
  const rivalId = teams[side === 'home' ? 'away' : 'home'].id;
  const games = useMemo(() => select(trends[side], venue, Number(count), rivalId), [trends, side, venue, count]);

  const players = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; starts: number; bars: { game: HistoryGame; value: number | null }[] }>();
    for (const game of games) {
      for (const p of game.players) {
        const row = byId.get(p.id) || { id: p.id, name: p.name, starts: 0, bars: [] };
        row.bars.push({ game, value: p.stats[metric] });
        if (p.starter) row.starts++;
        byId.set(p.id, row);
      }
    }
    return [...byId.values()]
      .map((r) => {
        const values = r.bars.map((b) => b.value);
        return {
          ...r,
          avg: average(values),
          t: tally(values, line, 'over'),
          odd: trends.odds?.players.find((o) => o.playerId === r.id && o.metric === metric && o.line === line)?.odd ?? null,
        };
      })
      .filter((r) => r.avg !== null)
      // Someone who played once must not lead the list
      .sort((a, b) => Number(b.bars.length >= 3) - Number(a.bars.length >= 3) || b.t.hits / b.t.games - a.t.hits / a.t.games || b.avg! - a.avg!);
  }, [games, metric, line, trends]);

  const player = players.find((p) => p.id === chosenId) || players[0];
  const noun = PLAYER_METRICS.find((m) => m.id === metric)!.label.toLowerCase();

  return (
    <>
      <section className="bg-[#121c2d] rounded-xl p-3 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Dropdown
            label="Equipo" value={side}
            onChange={(v) => {
              setSide(v);
              setChosenId('');
            }}
            options={[{ id: 'home', label: teams.home.name }, { id: 'away', label: teams.away.name }]}
          />
          <Dropdown
            label="Jugador" value={player?.id || ''} onChange={setChosenId}
            options={[...players].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ id: p.id, label: p.name }))}
          />
          <Dropdown label="Partidos del equipo" value={count} onChange={setCount} options={COUNTS} />
          <Dropdown label="Dónde jugó" value={venue} onChange={setVenue} options={VENUES} />
        </div>
        {!player ? (
          <p className="text-sm text-slate-300 py-10 text-center">Datos de jugadores: {NOT_AVAILABLE.toLowerCase()}.</p>
        ) : (
          <>
            <Heading title={`${player.name}: ${noun}`} t={player.t} line={line} avg={player.avg} />
            <TrendChart line={line} valueLabel={noun} bars={player.bars} />
            <LineStepper line={line} onChange={setLine}>
              <span className="text-sm text-slate-300">
                {player.odd ? (
                  <>Cuota <strong className="text-white">{formatOdd(player.odd)}</strong>, necesita {neededPercent(player.odd)}%</>
                ) : (
                  `Cuota: ${NOT_AVAILABLE.toLowerCase()}`
                )}
              </span>
              <SavePick
                key={`${player.id}${metric}${line}`}
                match={match}
                selection={{ kind: 'player', metric, playerId: player.id, playerName: player.name, line }}
                tally={player.t} odd={player.odd} source="manual" store={store}
              />
            </LineStepper>
          </>
        )}
        <div className="pt-4 border-t border-slate-750">
          <Chips
            label="Mercado" options={PLAYER_METRICS} value={metric}
            onChange={(v) => {
              setMetric(v);
              setLine(0.5);
            }}
          />
        </div>
      </section>

      {players.length > 0 && (
        <section className="bg-[#182337] rounded-xl p-4">
          <h4 className="font-bold text-white text-sm mb-1">Más de {line} {noun}: los que más lo cumplen</h4>
          <ul className="divide-y divide-slate-750">
            {players.slice(0, PLAYERS_LISTED).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === player?.id}
                  onClick={() => setChosenId(p.id)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <span className="min-w-0">
                    <span className={`block text-sm font-semibold truncate group-hover:text-sky-300 ${p.id === player?.id ? 'text-sky-300' : 'text-white'}`}>{p.name}</span>
                    <span className="block text-xs text-slate-400">Promedio {oneDecimal(p.avg)} • titular en {p.starts} de {p.bars.length}</span>
                    {live?.state === 'pre' && live.hasLineup && (
                      <span className={`block text-xs font-semibold ${lineupText(live, p.id) === 'titular' ? 'text-emerald-300' : 'text-amber-200'}`}>Hoy: {lineupText(live, p.id)}</span>
                    )}
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-bold text-white">{tallyText(p.t)}</span>
                    <span className="block text-xs text-slate-400">
                      {p.odd ? `Cuota ${formatOdd(p.odd)}, necesita ${neededPercent(p.odd)}%` : `Cuota: ${NOT_AVAILABLE.toLowerCase()}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-400 mt-2">
            Solo cuenta los partidos que jugó cada uno. ESPN no publica los minutos, así que un suplente cuenta igual que un
            titular. Confirma la alineación antes de apostar.
          </p>
        </section>
      )}
    </>
  );
};
