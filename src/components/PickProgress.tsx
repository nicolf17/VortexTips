import React from 'react';
import { SavedPick } from '../types/football';
import { LiveMatch } from '../types/live';
import { lineupText, playerIdOf, progressOf } from '../utils/live';
import { signed } from '../utils/nba';

/** How a saved pick is going with the numbers of this moment. */
export const PickProgressRow: React.FC<{ pick: SavedPick; live: LiveMatch | undefined }> = ({ pick, live }) => {
  const s = pick.selection;
  const p = live && progressOf(s, live);
  const playerId = playerIdOf(s);
  const lineup = live && playerId ? lineupText(live, playerId) : null;
  const isMargin = s.kind === 'nba' && (s.market === 'winner' || s.market === 'handicap');
  const hasStarted = Boolean(p && p.status !== 'waiting');

  let detail = '';
  if (p && hasStarted) {
    if (p.value === null) detail = lineup === 'suplente' ? 'Aún no entra' : 'Este dato aún no está publicado';
    else if (isMargin) {
      const team = s.side === 'home' ? pick.homeName : pick.awayName;
      const isIn = p.value > p.line;
      detail = `${p.value === 0 ? 'Van empatados' : `${team} va ${p.value > 0 ? 'ganando' : 'perdiendo'} por ${Math.abs(p.value)}`}${s.market === 'handicap' ? ` (hándicap ${signed(s.line)})` : ''}: ahora ${isIn ? 'se cumple' : 'no se cumple'}`;
    } else if (s.kind === 'btts') detail = p.value ? 'Ya anotaron los dos' : 'Aún no anotan los dos';
    else if (p.side === 'over') detail = p.value > p.line ? `Lleva ${p.value}` : `Lleva ${p.value}, ${Math.floor(p.line) + 1 - p.value === 1 ? 'falta 1' : `faltan ${Math.floor(p.line) + 1 - p.value}`}`;
    else detail = p.value < p.line ? `Lleva ${p.value}, el límite es ${Math.ceil(p.line) - 1}` : `Lleva ${p.value}`;
  }
  const badge =
    !p || p.status === 'waiting' ? null
    : p.status === 'won' ? { text: 'Ya se cumplió', style: 'text-emerald-300' }
    : p.status === 'lost' ? { text: 'Ya no se cumple', style: 'text-rose-300' }
    : live!.state === 'post' ? { text: 'Terminado', style: 'text-slate-300' }
    : { text: 'En juego', style: 'text-sky-300' };
  const showBar = p && hasStarted && !isMargin && s.kind !== 'btts' && p.value !== null;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 text-sm">
        <span className="font-semibold text-white">{pick.label}</span>
        {badge && <span className={`text-xs font-bold shrink-0 pt-0.5 ${badge.style}`}>{badge.text}</span>}
      </div>
      {showBar && (
        <div className="h-2 my-1.5 rounded-full bg-slate-700/70 overflow-hidden" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${p.status === 'won' ? 'bg-emerald-500' : p.status === 'lost' ? 'bg-rose-500' : p.side === 'over' ? 'bg-sky-500' : 'bg-amber-500'}`}
            style={{ width: `${Math.min(100, (p.value! / (Math.floor(p.line) + 1)) * 100)}%` }}
          />
        </div>
      )}
      <p className={`text-xs ${lineup === 'no está convocado' || (!hasStarted && lineup === 'suplente') ? 'text-amber-200' : 'text-slate-300'}`}>
        {[detail, lineup && lineup[0].toUpperCase() + lineup.slice(1)].filter(Boolean).join(' • ')}
      </p>
      {live?.beyond90 && live.state === 'in' && <p className="text-xs text-amber-200">Hay prórroga: normalmente solo cuentan los 90 minutos.</p>}
    </div>
  );
};
