import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { LiveMatch, LivePlayer, LiveTeam } from '../types/live';
import { columnsOf, lineupText, positionGroup, positionName, StatColumn } from '../utils/live';
import { NOT_AVAILABLE } from '../utils/format';
import { PickMatch } from '../utils/usePicks';
import { useTracking } from '../utils/useTracking';
import { FollowButton } from './FollowButton';
import { PickProgressRow } from './PickProgress';

const TeamTable: React.FC<{ team: LiveTeam; name: string; live: LiveMatch; match: PickMatch; columns: StatColumn[]; sortBy: string | null; onSort: (id: string | null) => void }> = ({
  team, name, live, match, columns, sortBy, onSort,
}) => {
  const { isPlayerFollowed, togglePlayer } = useTracking();
  const isNba = live.leagueSlug === 'nba';
  const hasStarted = live.state !== 'pre';
  // In the NBA, by points until another column is chosen, and never mixing starters and bench
  const sorted = hasStarted ? columns.find((c) => c.id === (sortBy ?? (isNba ? 'points' : null))) : undefined;
  // Without a figure they go last, also behind those who have a zero
  const figure = (p: LivePlayer) => (p.state === 'bench' ? -1 : p.stats[sorted!.id] ?? -1);
  const byFigure = (a: LivePlayer, b: LivePlayer) => (sorted ? figure(b) - figure(a) || (b.stats.minutes ?? 0) - (a.stats.minutes ?? 0) : 0);
  const groups = (isNba ? [
    { title: 'Quinteto titular', players: team.players.filter((p) => p.starter).sort(byFigure) },
    { title: 'Suplentes', players: team.players.filter((p) => !p.starter).sort(byFigure) },
  ] : sorted ? [
    { title: `Por ${sorted.label.toLowerCase()}`, players: [...team.players].sort((a, b) => figure(b) - figure(a) || Number(b.starter) - Number(a.starter)) },
  ] : [
    { title: 'Titulares', players: team.players.filter((p) => p.starter).sort((a, b) => positionGroup(a.position) - positionGroup(b.position)) },
    // Those who came on first: they are the ones with numbers
    { title: 'Suplentes', players: team.players.filter((p) => !p.starter).sort((a, b) => Number(a.state === 'bench') - Number(b.state === 'bench')) },
  ]).filter((g) => g.players.length > 0);

  const detailOf = (p: LivePlayer) => {
    const saves = p.position === 'G' && !isNba && hasStarted && p.stats.saves !== null ? `${p.stats.saves} ${p.stats.saves === 1 ? 'parada' : 'paradas'}` : '';
    const change = hasStarted && !isNba && p.subMinute ? lineupText(live, p.id) : '';
    return [positionName(p.position, isNba), change, saves].filter(Boolean).join(' • ');
  };

  return (
    <section className="bg-[#182337] rounded-xl p-3 sm:p-4 border border-slate-750 min-w-0">
      <h4 className="font-bold text-white text-sm">{name}</h4>
      {!isNba && <p className="text-xs text-slate-400 mt-0.5">Formación: {team.formation || NOT_AVAILABLE.toLowerCase()}</p>}
      <table className="w-full mt-2 text-xs table-fixed">
        {groups.map((g, i) => (
          <tbody key={g.title}>
            <tr className="text-xs text-slate-400">
              <th scope="colgroup" className={`text-left font-bold ${i > 0 ? 'pt-4' : 'pt-1'} pb-1`}>{g.title}</th>
              {hasStarted && columns.map((c) => (
                <th key={c.id} scope="col" aria-sort={sorted?.id === c.id ? 'descending' : undefined} className="w-[7.6%] sm:w-9 p-0 align-bottom">
                  <button
                    type="button"
                    title={sortBy === c.id ? 'Volver al orden normal' : `Ordenar por ${c.label.toLowerCase()}`}
                    aria-label={sortBy === c.id ? `Quitar el orden por ${c.label.toLowerCase()}` : `Ordenar por ${c.label.toLowerCase()}, de más a menos`}
                    onClick={() => onSort(sortBy === c.id || (isNba && c.id === 'points') ? null : c.id)}
                    className={`w-full py-2 text-center font-semibold cursor-pointer border-b-2 ${sorted?.id === c.id ? 'text-sky-300 border-sky-400' : 'border-transparent hover:text-white'}`}
                  >
                    {c.short}
                  </button>
                </th>
              ))}
            </tr>
            {g.players.map((p) => {
              const isOn = isPlayerFollowed(match.id, p.id);
              const isIdle = hasStarted && p.state === 'bench';
              return (
                <tr key={p.id} className={`border-t border-slate-750 ${isOn ? 'bg-[#0e2747]' : ''}`}>
                  <th scope="row" className="text-left font-normal py-1.5">
                    <span className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        aria-pressed={isOn}
                        aria-label={`${isOn ? 'Dejar de seguir' : 'Seguir'} a ${p.name}`}
                        title={isOn ? 'Dejar de seguir' : 'Seguir a este jugador'}
                        onClick={() => togglePlayer(match, { id: p.id, name: p.name })}
                        className="p-1.5 -ml-1 shrink-0 cursor-pointer text-slate-500 hover:text-amber-300"
                      >
                        <Star className={`w-4 h-4 ${isOn ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <span className="hidden sm:block w-5 text-center font-bold text-slate-400 tabular-nums shrink-0">{p.jersey}</span>
                      <span className="min-w-0">
                        <span className={`block truncate font-semibold ${isIdle && !p.isOnField ? 'text-slate-400' : 'text-white'}`} title={p.name}>
                          {p.isOnField && <span role="img" aria-label="En cancha" title="En cancha" className="inline-block w-2 h-2 mr-1.5 rounded-full bg-emerald-400 align-middle" />}
                          <span className={hasStarted ? 'sm:hidden' : 'hidden'}>{p.shortName}</span>
                          <span className={hasStarted ? 'hidden sm:inline' : ''}>{p.name}</span>
                        </span>
                        <span className="block truncate text-xs text-slate-400">{detailOf(p)}</span>
                      </span>
                    </span>
                  </th>
                  {hasStarted && columns.map((c) => {
                    const v = p.stats[c.id];
                    return (
                      <td key={c.id} className={`text-center tabular-nums ${v ? 'text-white font-bold' : 'text-slate-500'}`}>
                        {isIdle || v === null || v === undefined ? '–' : v}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </section>
  );
};

/** Lineups before the match, and what each player has done once it starts. */
export const LivePlayers: React.FC<{ live: LiveMatch | null; hasFailed: boolean; match: PickMatch }> = ({ live, hasFailed, match }) => {
  const { tracked } = useTracking();
  const [side, setSide] = useState<'home' | 'away'>('home');
  const [sortBy, setSortBy] = useState<string | null>(null);
  const names = { home: match.homeTeam.name, away: match.awayTeam.name };
  const box = 'bg-[#182337] rounded-xl p-5 border border-slate-750 text-sm text-slate-300';
  if (!live) {
    return <p role="status" className={box}>{hasFailed ? 'No se pudieron cargar los jugadores. Se intenta de nuevo en unos segundos.' : 'Cargando jugadores...'}</p>;
  }
  const isNba = live.leagueSlug === 'nba';
  if (live.home.players.length + live.away.players.length === 0) {
    return (
      <div className={`${box} space-y-3`}>
        <p>
          {live.state !== 'pre'
            ? `Alineaciones y estadísticas de jugadores: ${NOT_AVAILABLE.toLowerCase()} para este partido.`
            : isNba
              ? 'Los quintetos aún no salen. ESPN suele publicarlos casi al empezar el partido.'
              : 'Las alineaciones aún no salen. Suelen publicarse cerca de una hora antes; en ligas pequeñas puede que no se publiquen.'}
        </p>
        {live.state === 'pre' && <FollowButton match={match} />}
      </div>
    );
  }
  const columns = columnsOf(live.leagueSlug);
  const picks = tracked.find((t) => t.id === match.id)?.picks || [];
  return (
    <div className="space-y-4">
      {picks.length > 0 && (
        <section className="bg-[#182337] rounded-xl p-4 border border-slate-750 space-y-3">
          <h4 className="font-bold text-white text-sm">Tus picks en este partido</h4>
          {picks.map((p) => <PickProgressRow key={p.id} pick={p} live={live} />)}
        </section>
      )}
      <div role="group" aria-label="Equipo" className="flex gap-1 p-1 rounded-xl bg-[#0f1725]">
        {(['home', 'away'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => setSide(s)}
            className={`flex-1 min-w-0 truncate px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${side === s ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
          >
            {names[s]}
          </button>
        ))}
      </div>
      {live[side].players.some((p) => p.isOnField) && (
        <p className="flex items-center gap-1.5 text-xs text-slate-300"><span className="w-2 h-2 rounded-full bg-emerald-400" /> En cancha ahora</p>
      )}
      {live[side].players.length > 0 ? (
        <TeamTable key={side} team={live[side]} name={names[side]} live={live} match={match} columns={columns} sortBy={sortBy} onSort={setSortBy} />
      ) : (
        <p className={box}>Jugadores de {names[side]}: {NOT_AVAILABLE.toLowerCase()}.</p>
      )}
      <p className="text-xs text-slate-400">
        {live.state !== 'pre' && `Toca una columna para ordenar de más a menos, y otra vez para volver a ${isNba ? 'puntos' : 'titulares y suplentes'}. `}
        Toca la estrella para seguir a un jugador en Mis picks.{' '}
        {live.state !== 'pre' && `${columns.map((c) => `${c.short}: ${c.label.toLowerCase()}`).join(' • ')}. `}
        {live.state === 'in' && 'Se actualiza cada 20 segundos; ESPN puede ir uno o dos minutos por detrás.'}
      </p>
    </div>
  );
};
