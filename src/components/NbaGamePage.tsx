import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { NbaGame, NbaGameData, NbaHistoryGame, NbaMetric, NbaSelection, NbaTeam } from '../types/nba';
import { fetchNbaGameData } from '../services/api';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';
import {
  countOf, expectedScore, NBA_NOUN, NBA_PLAYER_METRICS, NBA_SAMPLE, NBA_TEAM_METRICS, nbaValue, NbaView,
} from '../utils/nba';
import { average, neededPercent, pooledValues, recent, tally, viewsFor } from '../utils/trends';
import { pairColors } from '../utils/teamColors';
import { useFullPage } from '../utils/useFullPage';
import { useLiveMatch } from '../utils/useLiveMatch';
import { FollowButton } from './FollowButton';
import { LivePlayers } from './LivePlayers';
import { nbaPickMatch, PickMatch, PicksStore } from '../utils/usePicks';
import { NbaAnalysis } from './NbaAnalysis';
import { SavePick } from './SavePick';
import { TrendChart } from './TrendChart';
import { ColorBand, LiveScore, PlayerPhoto, TeamCrest } from './Visuals';
import {
  Chips, countOptions, Dropdown, Heading, LineStepper, MarketSide, oneDecimal, otherVenue, select, tallyText, Venue, VENUES,
} from './TrendControls';

type Side = 'home' | 'away';
const COUNTS = countOptions([5, 10, 15]);
const VIEW_TEXT: Record<NbaView, string> = { total: 'total del partido', own: 'a favor', against: 'en contra' };

interface SectionProps {
  data: NbaGameData;
  match: PickMatch;
  store: PicksStore;
}

const TeamHead: React.FC<{ team: NbaTeam; color: string; place: string; isRight?: boolean }> = ({ team, color, place, isRight }) => (
  <div className={`flex-1 min-w-0 flex flex-col items-center gap-2 text-center sm:gap-3 ${isRight ? 'sm:flex-row-reverse sm:text-right' : 'sm:flex-row sm:text-left'}`}>
    <TeamCrest src={team.logo} color={color} fallback={team.name.slice(0, 3)} />
    <div className="min-w-0">
      <h3 className="text-sm sm:text-lg font-bold text-white leading-tight">{team.fullName}</h3>
      <p className="text-xs text-slate-400 mt-0.5">{place} • {team.record || NOT_AVAILABLE}</p>
    </div>
  </div>
);

/** Average of both teams in what the chart is counting. */
const BothAverage: React.FC<{ data: NbaGameData; metric: NbaMetric }> = ({ data, metric }) => {
  const avg = (side: Side) => average(recent(data[side], NBA_SAMPLE).map((g) => nbaValue(g, metric, 'own')));
  const [home, away] = [avg('home'), avg('away')];
  if (home === null || away === null) return null;
  return (
    <p className="text-sm text-slate-300">
      Promedio de los dos equipos en {NBA_NOUN[metric]}: <strong className="text-white">{oneDecimal((home + away) / 2)}</strong>
      <span className="text-slate-400"> ({data.game.home.name} {oneDecimal(home)}, {data.game.away.name} {oneDecimal(away)})</span>
    </p>
  );
};

const Averages: React.FC<{ data: NbaGameData }> = ({ data }) => {
  const { game } = data;
  const games = { home: recent(data.home, NBA_SAMPLE), away: recent(data.away, NBA_SAMPLE) };
  const score = expectedScore(data);
  const rows: { label: string; metric: NbaMetric; view: NbaView }[] = [
    { label: 'Puntos anotados', metric: 'points', view: 'own' },
    { label: 'Puntos recibidos', metric: 'points', view: 'against' },
    { label: 'Total de sus partidos', metric: 'points', view: 'total' },
    ...NBA_TEAM_METRICS.slice(1).map(({ id, label }) => ({ label, metric: id, view: 'own' as const })),
  ];
  return (
    <section className="bg-[#182337] rounded-xl p-4 space-y-3">
      <div>
        <h4 className="font-bold text-white text-sm">Promedios por partido</h4>
        <p className="text-xs text-slate-400 mt-0.5">Últimos {NBA_SAMPLE} partidos de cada equipo.</p>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-slate-400 border-b border-slate-750">
            <th scope="col" className="text-left font-semibold py-2"><span className="sr-only">Dato</span></th>
            <th scope="col" className="text-right font-semibold py-2 px-1">{game.home.name}</th>
            <th scope="col" className="text-right font-semibold py-2 px-1">{game.away.name}</th>
            <th scope="col" className="text-right font-bold text-sky-200 py-2 pl-1">Los dos</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-750">
          {rows.map((r) => {
            const [h, a] = (['home', 'away'] as const).map((s) => average(games[s].map((g) => nbaValue(g, r.metric, r.view))));
            return (
              <tr key={r.label} className="tabular-nums">
                <th scope="row" className="text-left font-medium text-slate-300 py-2">{r.label}</th>
                <td className="text-right text-white py-2 px-1">{oneDecimal(h)}</td>
                <td className="text-right text-white py-2 px-1">{oneDecimal(a)}</td>
                <td className="text-right font-bold text-sky-200 py-2 pl-1">{oneDecimal(h === null || a === null ? null : (h + a) / 2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {score && (
        <p className="text-xs text-slate-300 pt-3 border-t border-slate-750">
          Marcador según estos promedios: <strong className="text-white">{game.home.name} {score.home} - {game.away.name} {score.away}</strong>.
          Es una cuenta de lo que uno anota y el otro recibe, no una predicción.
        </p>
      )}
    </section>
  );
};

const PLAYERS_LISTED = 12;

const PlayerProps: React.FC<SectionProps> = ({ data, match, store }) => {
  const { game } = data;
  const [side, setSide] = useState<Side>('home');
  const [count, setCount] = useState<string>('10');
  const [venue, setVenue] = useState<Venue>('all');
  const [metric, setMetric] = useState<NbaMetric>('points');
  const [chosenId, setChosenId] = useState<string>('');
  const [chosenLine, setChosenLine] = useState<number | null>(null);

  const rival = game[side === 'home' ? 'away' : 'home'];
  const games = useMemo(() => select(data[side], venue, Number(count), rival.id), [data, side, venue, count]);

  const players = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; bars: { game: NbaHistoryGame; value: number | null; minutes: number | null }[] }>();
    for (const g of games) {
      for (const p of g.players) {
        const row = byId.get(p.id) || { id: p.id, name: p.name, bars: [] };
        row.bars.push({ game: g, value: countOf(p.stats, metric), minutes: p.minutes });
        byId.set(p.id, row);
      }
    }
    return [...byId.values()]
      .map((r) => {
        const values = r.bars.map((b) => b.value);
        const lines = data.playerLines.filter((l) => l.playerId === r.id && l.metric === metric);
        // The bookmaker's main line is the one with both sides
        const main = lines.find((l) => l.under !== null) || null;
        const injury = data.injuries?.find((i) => i.playerId === r.id);
        return {
          ...r, values, lines, main,
          avg: average(values),
          minutes: average(r.bars.map((b) => b.minutes)),
          status: injury ? (injury.isOut ? 'Baja' : 'En duda') : '',
        };
      })
      .filter((r) => r.avg !== null)
      .sort((a, b) => Number(Boolean(b.main)) - Number(Boolean(a.main)) || b.avg! - a.avg!);
  }, [games, metric, data]);

  const player = players.find((p) => p.id === chosenId) || players[0];
  const line = chosenLine ?? player?.main?.line ?? Math.floor(player?.avg ?? 0) + 0.5;
  const published = player?.lines.find((l) => l.line === line);
  const noun = NBA_NOUN[metric];
  const withReset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setChosenLine(null);
  };

  return (
    <>
      <section className="bg-[#121c2d] rounded-xl p-3 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Dropdown
            label="Equipo" value={side}
            onChange={withReset((v: Side) => {
              setSide(v);
              setChosenId('');
            })}
            options={[{ id: 'home', label: game.home.name }, { id: 'away', label: game.away.name }]}
          />
          <Dropdown
            label="Jugador" value={player?.id || ''} onChange={withReset(setChosenId)}
            options={[...players].sort((a, b) => (b.minutes ?? 0) - (a.minutes ?? 0)).map((p) => ({ id: p.id, label: p.status ? `${p.name} (${p.status.toLowerCase()})` : p.name }))}
          />
          <Dropdown label="Partidos del equipo" value={count} onChange={setCount} options={COUNTS} />
          <Dropdown label="Dónde jugó" value={venue} onChange={setVenue} options={VENUES} />
        </div>
        {!player ? (
          <p className="text-sm text-slate-300 py-10 text-center">No hay partidos con estas opciones.</p>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <PlayerPhoto key={player.id} playerId={player.id} name={player.name} className="w-16 h-16" />
              <div className="space-y-1 min-w-0">
              <Heading title={`${player.name}: ${noun}`} t={tally(player.values, line, 'over')} line={line} avg={player.avg} />
              <BothAverage data={data} metric={metric} />
              {player.status && <p className="text-sm font-semibold text-amber-200">{player.status} por lesión según ESPN.</p>}
              </div>
            </div>
            <TrendChart
              line={line} valueLabel={noun}
              bars={player.bars.map((b) => ({ game: b.game, value: b.value, note: b.minutes === null ? undefined : `${b.minutes} min` }))}
            />
            <LineStepper line={line} onChange={setChosenLine}>
              {player.main && line !== player.main.line && (
                <button type="button" onClick={() => setChosenLine(null)} className="text-sm font-semibold text-sky-300 hover:text-sky-200 cursor-pointer">
                  Volver a la línea de la casa ({player.main.line})
                </button>
              )}
            </LineStepper>
          </>
        )}
        <div className="pt-4 border-t border-slate-750">
          <Chips label="Mercado" options={NBA_PLAYER_METRICS} value={metric} onChange={withReset(setMetric)} />
        </div>
      </section>

      {player && (
        <section className="space-y-2">
          <h4 className="font-bold text-white text-sm">{player.name}: historial y cuota</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['over', 'under'] as const).map((dir) => {
              const t = tally(player.values, line, dir);
              const odd = published?.[dir] ?? null;
              const selection: NbaSelection = { kind: 'nba', market: 'player', metric, playerId: player.id, playerName: player.name, side: dir, line };
              return (
                <MarketSide key={dir} title={`${dir === 'over' ? 'Más' : 'Menos'} de ${line}`} t={t} odd={odd} totalLabel="Se cumplió">
                  <SavePick key={`${player.id}${metric}${dir}${line}`} match={match} selection={selection} tally={t} odd={odd} source="manual" store={store} />
                </MarketSide>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">“Necesita” es el porcentaje de aciertos con el que esa cuota no gana ni pierde. La prórroga cuenta.</p>
        </section>
      )}

      {players.length > 0 && (
        <section className="bg-[#182337] rounded-xl p-4">
          <h4 className="font-bold text-white text-sm mb-1">Jugadores de {game[side].name}: {noun}</h4>
          <ul className="divide-y divide-slate-750">
            {players.slice(0, PLAYERS_LISTED).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === player?.id}
                  onClick={() => withReset(setChosenId)(p.id)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer group"
                >
                  <PlayerPhoto playerId={p.id} name={p.name} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm font-semibold truncate group-hover:text-sky-300 ${p.id === player?.id ? 'text-sky-300' : 'text-white'}`}>
                      {p.name}
                      {p.status && <span className="text-amber-200 font-medium"> • {p.status}</span>}
                    </span>
                    <span className="block text-xs text-slate-400">Promedio {oneDecimal(p.avg)} • {oneDecimal(p.minutes)} min • {p.bars.length} partidos</span>
                  </span>
                  <span className="text-right shrink-0">
                    {p.main ? (
                      <>
                        <span className="block text-sm font-bold text-white">Más de {p.main.line}: {tallyText(tally(p.values, p.main.line, 'over'))}</span>
                        <span className="block text-xs text-slate-400">Cuota {formatOdd(p.main.over)}, necesita {neededPercent(p.main.over)}%</span>
                      </>
                    ) : (
                      <span className="block text-xs text-slate-400">Línea: {NOT_AVAILABLE.toLowerCase()}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-400 mt-2">Solo cuenta los partidos que jugó cada uno. Confirma los lesionados poco antes del partido: en la NBA cambian el mismo día.</p>
        </section>
      )}
    </>
  );
};

const TeamStats: React.FC<SectionProps> = ({ data, match, store }) => {
  const { game } = data;
  const [side, setSide] = useState<Side>('home');
  const [view, setView] = useState<NbaView>('total');
  const [count, setCount] = useState<string>('10');
  const [venue, setVenue] = useState<Venue>('all');
  const [metric, setMetric] = useState<NbaMetric>('points');
  const [chosenLine, setChosenLine] = useState<number | null>(null);

  const other: Side = side === 'home' ? 'away' : 'home';
  // What a team allows belongs to the market of its rival
  const scope = view === 'total' ? 'match' as const : view === 'own' ? side : other;
  const views = viewsFor(scope);
  const games = useMemo(
    () => ({
      [side]: select(data[side], venue, Number(count), game[other].id),
      [other]: select(data[other], otherVenue[venue], Number(count), game[side].id),
    }) as Record<Side, NbaHistoryGame[]>,
    [data, side, venue, count]
  );
  const values = games[side].map((g) => nbaValue(g, metric, view));
  const rivalValues = games[other].map((g) => nbaValue(g, metric, views[other]));
  const pooled = pooledValues(games.home, games.away, (g, s) => nbaValue(g, metric, views[s]));
  const lines = metric !== 'points' ? [] : scope === 'match' ? (game.odds.total ? [game.odds.total] : []) : data.teamPoints[scope];
  const line = chosenLine ?? lines[0]?.line ?? Math.floor(average(pooled) ?? 0) + 0.5;
  const published = lines.find((l) => l.line === line);
  const noun = NBA_NOUN[metric];
  const hasData = values.some((v) => v !== null);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setChosenLine(null);
  };

  return (
    <>
      <section className="bg-[#121c2d] rounded-xl p-3 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Dropdown label="Equipo" value={side} onChange={reset(setSide)} options={[{ id: 'home', label: game.home.name }, { id: 'away', label: game.away.name }]} />
          <Dropdown
            label="Qué contar" value={view} onChange={reset(setView)}
            options={[{ id: 'total', label: 'Total del partido' }, { id: 'own', label: 'A favor' }, { id: 'against', label: 'En contra' }]}
          />
          <Dropdown label="Partidos" value={count} onChange={setCount} options={COUNTS} />
          <Dropdown label="Dónde jugó" value={venue} onChange={setVenue} options={VENUES} />
        </div>
        {!hasData ? (
          <p className="text-sm text-slate-300 py-10 text-center">No hay partidos con estas opciones.</p>
        ) : (
          <>
            <div className="space-y-1">
              <Heading title={`${game[side].name}: ${noun}, ${VIEW_TEXT[view]}`} t={tally(values, line, 'over')} line={line} avg={average(values)} />
              <BothAverage data={data} metric={metric} />
            </div>
            <TrendChart line={line} valueLabel={noun} bars={games[side].map((g, i) => ({ game: g, value: values[i] }))} />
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
          <Chips label="Mercado" options={NBA_TEAM_METRICS} value={metric} onChange={reset(setMetric)} />
        </div>
      </section>
      {hasData && (
        <section className="space-y-2">
          <h4 className="font-bold text-white text-sm first-letter:uppercase">{noun}{scope === 'match' ? '' : ` de ${game[scope].name}`}: historial y cuota</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['over', 'under'] as const).map((dir) => {
              const t = tally(pooled, line, dir);
              const odd = published?.[dir] ?? null;
              const selection: NbaSelection = { kind: 'nba', market: 'total', metric, scope, side: dir, line };
              return (
                <MarketSide
                  key={dir} title={`${dir === 'over' ? 'Más' : 'Menos'} de ${line}`} t={t} odd={odd}
                  rows={[
                    { label: `${game[side].name} (${VIEW_TEXT[view]})`, t: tally(values, line, dir) },
                    { label: `${game[other].name} (${VIEW_TEXT[views[other]]})`, t: tally(rivalValues, line, dir) },
                  ]}
                >
                  <SavePick key={`${metric}${scope}${dir}${line}`} match={match} selection={selection} tally={t} odd={odd} source="manual" store={store} />
                </MarketSide>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
};

export const NbaGamePage: React.FC<{ game: NbaGame; date: string; onClose: () => void; store: PicksStore }> = ({ game: listed, date, onClose, store }) => {
  const { live, hasFailed: hasLiveFailed } = useLiveMatch(listed.id, 'nba');
  // The list may be older than the live data
  const game: NbaGame =
    !live || live.state === 'pre' || (live.state === 'post' && !live.isCompleted)
      ? listed
      : {
          ...listed, status: live.state === 'in' ? 'LIVE' : 'FINISHED', detail: live.clock,
          home: { ...listed.home, score: live.home.score ?? listed.home.score }, away: { ...listed.away, score: live.away.score ?? listed.away.score },
        };
  const [data, setData] = useState<NbaGameData | null>(null);
  const [error, setError] = useState<string>('');
  const [attempt, setAttempt] = useState<number>(0);
  const [subject, setSubject] = useState<'live' | 'players' | 'teams' | 'ai'>(listed.status === 'LIVE' || listed.status === 'FINISHED' ? 'live' : 'players');
  useFullPage(onClose);

  useEffect(() => {
    let cancelled = false;
    setError('');
    fetchNbaGameData(date, game.id)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [game.id, attempt]);

  const isUpcoming = game.status === 'SCHEDULED';
  const colors = pairColors(game.home, game.away);
  const match = nbaPickMatch(game);
  const hasStarted = game.status === 'LIVE' || game.status === 'FINISHED';
  const history: ['players' | 'teams' | 'ai', string][] = [
    ['players', hasStarted ? 'Historial jugadores' : 'Jugadores'], ['teams', hasStarted ? 'Historial equipos' : 'Equipos'],
    ...(isUpcoming ? [['ai', 'Análisis IA'] as ['ai', string]] : []),
  ];
  const tabs: ['live' | 'players' | 'teams' | 'ai', string][] = hasStarted
    ? [['live', game.status === 'LIVE' ? 'En vivo' : 'Estadísticas'], ...history]
    : [...history, ['live', 'Alineación']];

  return (
    <div role="dialog" aria-modal="true" aria-label={`${game.away.fullName} en casa de ${game.home.fullName}`} className="fixed inset-0 z-50 bg-[#0d1522] text-slate-100 overflow-y-auto overflow-x-hidden">
      <div className="max-w-7xl mx-auto min-h-full bg-[#141d2e] lg:border-x border-slate-750">
        <div className="sticky top-0 z-20 px-3 sm:px-5 py-2.5 border-b border-slate-750 flex items-center justify-between gap-3 bg-[#0f1725]">
          <button type="button" onClick={onClose} className="flex items-center gap-2 px-2 py-1.5 -ml-1 rounded-lg text-sm font-bold text-slate-200 hover:text-white hover:bg-slate-800 cursor-pointer">
            <ArrowLeft className="w-5 h-5" /> Volver
          </button>
          <span className="flex items-center gap-3 min-w-0">
            <span className="text-xs text-slate-400 truncate">NBA • {game.venue || NOT_AVAILABLE}</span>
            {(game.status === 'SCHEDULED' || game.status === 'LIVE') && <FollowButton match={match} />}
          </span>
        </div>
        <ColorBand colors={colors} />
        <div className="px-3 sm:px-6 py-4 bg-[#162236] border-b border-slate-750 flex items-center gap-3">
          <TeamHead team={game.home} color={colors[0]} place="En casa" />
          <div className="text-center shrink-0">
            {game.home.score !== null && game.status !== 'POSTPONED' ? (
              <p className="text-2xl font-bold text-white tabular-nums"><LiveScore value={game.home.score} className="px-1" /> - <LiveScore value={game.away.score} className="px-1" /></p>
            ) : (
              <p className="text-base font-bold text-white">{game.kickoffTime}</p>
            )}
            <p className={`text-xs mt-0.5 ${game.status === 'LIVE' ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
              {game.status === 'LIVE' ? game.detail : game.status === 'FINISHED' ? 'Finalizado' : game.status === 'POSTPONED' ? 'Aplazado' : 'Hora Colombia'}
            </p>
          </div>
          <TeamHead team={game.away} color={colors[1]} place="Fuera" isRight />
        </div>

        <div className="p-3 sm:p-5">
          <div className={isUpcoming && data ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start' : ''}>
            <div className="min-w-0 space-y-4">
              <div role="group" aria-label="Qué ver" className="flex gap-1 p-1 rounded-xl bg-[#0f1725]">
                {/* On phones the analysis is one more tab; on wide screens it is always beside the chart */}
                {tabs.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={subject === id}
                    onClick={() => setSubject(id)}
                    className={`flex-1 px-1 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${id === 'ai' ? 'lg:hidden' : ''} ${subject === id ? 'bg-[#0f2442] text-sky-100' : 'text-slate-400 hover:text-white'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {subject === 'live' ? (
                <LivePlayers live={live} hasFailed={hasLiveFailed} match={match} />
              ) : error ? (
                <div role="alert" className="bg-[#182337] rounded-xl p-5 border border-amber-600/50 space-y-3 text-sm text-slate-200">
                  <p>{error}</p>
                  <button type="button" onClick={() => setAttempt(attempt + 1)} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                    Reintentar
                  </button>
                </div>
              ) : !data ? (
                <p role="status" className="bg-[#182337] rounded-xl p-5 border border-slate-750 text-sm text-slate-300">
                  Cargando los últimos partidos de los dos equipos. La primera vez tarda unos segundos...
                </p>
              ) : (
                <div className={`space-y-4 ${subject === 'ai' ? 'hidden lg:block' : ''}`}>
                  {subject === 'teams' ? (
                    <TeamStats data={data} match={match} store={store} />
                  ) : (
                    <PlayerProps data={data} match={match} store={store} />
                  )}
                  <Averages data={data} />
                </div>
              )}
            </div>
            {isUpcoming && data && (
              <div className={`min-w-0 ${subject === 'ai' ? '' : 'hidden lg:block'}`}>
                <NbaAnalysis data={data} date={date} match={match} store={store} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
