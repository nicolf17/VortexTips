import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchPickHistory } from '../services/api';
import { formatOdd } from '../utils/format';
import { againstClose, type HistoryFilter, type HistoryPick } from '../utils/history';
import { useData } from '../utils/useData';
import { Order, ResultTabs, RULE, shownGroup } from './FeaturedParts';
import { StatusBadge, Tile } from './PicksModule';

const percent = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString('es-CO', { maximumFractionDigits: 1 })}`;
const dayOf = (dateKey: string) => dateKey.split('-').reverse().join('/');
const CLOSE = { better: 'mejor que el cierre', same: 'igual que el cierre', worse: 'peor que el cierre' };
const closeText = (p: HistoryPick) => {
  const result = againstClose(p);
  if (!p.close || !result) return '';
  const hasMoved = p.close.line !== null && 'line' in p.selection && p.close.line !== p.selection.line;
  const text = ` • Cierre ${formatOdd(p.close.odd)}${hasMoved ? ` con línea ${p.close.line}` : ''}`;
  return p.status === 'PENDING' && p.startsAt > Date.now() ? '' : `${text} (${CLOSE[result]})`;
};
const ENOUGH = 50;
const PAGE = 20;

/** How the picks of the app have done. */
export const PickHistory: React.FC<{ order: Order; sport: HistoryFilter }> = ({ order, sport }) => {
  const { data, error, reload } = useData('pick_history', () => fetchPickHistory().then((d) => ({ data: d, at: Date.now() })), {
    everyMs: () => 5 * 60 * 1000, isMemoryOnly: true, isPartial: (d) => d.isPartial,
  });
  const [shown, setShown] = useState<number>(PAGE);
  const [chosen, setChosen] = useState<string | null>(null);
  if (!data) {
    return error ? (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#141f33] px-4 py-3 text-sm text-amber-200">
        <span>No se pudo cargar el historial.</span>
        <button type="button" onClick={() => reload()} className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer">Reintentar</button>
      </div>
    ) : (
      <p role="status" className="flex items-center gap-2 rounded-xl bg-[#141f33] px-4 py-3 text-sm text-slate-300">
        <RefreshCw className="w-4 h-4 animate-spin text-sky-400 shrink-0" /> Cargando el historial...
      </p>
    );
  }
  const s = data.summaries[order][sport];
  const picks = data.picks.filter((p) => p.kind === order && (sport === 'all' || p.sport === sport)).sort((a, b) => b.startsAt - a.startsAt);
  const closed = s.close.better + s.close.same + s.close.worse;
  const counts: Record<string, number> = { won: s.won, lost: s.decided - s.won + s.voided, pending: s.pending };
  const group = shownGroup(chosen, counts);
  const listed = picks.filter((p) => group.statuses.includes(p.status));
  if (group.id === 'pending') listed.reverse(); // the next to be played first
  return (
    <div className="space-y-4">
      {!data.isKept && (
        <p role="alert" className="rounded-xl bg-[#141f33] px-4 py-3 text-sm text-amber-200">
          Falta conectar la base de datos: este historial se puede borrar cuando el servidor se reinicie.
        </p>
      )}
      {picks.length === 0 ? (
        <p className="p-8 rounded-2xl bg-[#111D30] text-center text-sm text-slate-300">
          Aún no hay picks guardados. Se guardan solos a medida que salen en Mejores del día.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile
              label="Aciertos"
              value={s.decided ? `${s.won} de ${s.decided} (${percent(s.won / s.decided)})` : 'Sin resultados'}
              note={`${s.pending} pendientes${s.voided ? ` • ${s.voided} anulados` : ''}`}
            />
            <Tile
              label="Lo que estimaba la app"
              value={s.expected === null ? 'Sin resultados' : percent(s.expected)}
              note={s.needed === null ? 'Se compara con los aciertos' : `Las cuotas pedían ${percent(s.needed)} para no perder`}
            />
            <Tile
              label="Balance apostando 1 a cada pick"
              value={s.profit === null ? 'Sin resultados' : `${signed(s.profit)} unidades`}
              note={s.profit === null ? 'Falta el primer resultado' : `${signed((s.profit / s.decided) * 100)}% de lo apostado`}
            />
            <Tile
              label="Mejor cuota que la de cierre"
              value={closed ? `${s.close.better} de ${closed} (${percent(s.close.better / closed)})` : 'Sin datos'}
              note={closed ? `${s.close.same} iguales • ${s.close.worse} peores` : 'Se guarda desde los próximos partidos'}
            />
          </div>
          {s.decided < ENOUGH && <p className="text-sm text-slate-300">Con menos de {ENOUGH} resultados, la suerte todavía pesa mucho.</p>}
          <ResultTabs
            value={group.id}
            counts={counts}
            onChange={(id) => {
              setChosen(id);
              setShown(PAGE);
            }}
          />
          {listed.length === 0 && <p className="p-6 rounded-xl bg-[#111D30] text-center text-sm text-slate-300">No hay picks en este grupo.</p>}
          <ul className="space-y-2">
            {listed.slice(0, shown).map((p) => (
              <li key={`${p.matchId}_${p.kind}`} className="bg-[#111D30] rounded-xl border border-slate-750 p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-white text-sm">{p.label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{p.homeName} vs {p.awayName} • {p.league} • {dayOf(p.dateKey)}</p>
                  <p className="text-xs text-slate-300 mt-1">Cuota {formatOdd(p.odd)} • Estimado {percent(p.estimate)}{closeText(p)}</p>
                </div>
                <StatusBadge status={p.status} />
              </li>
            ))}
          </ul>
          {listed.length > shown && (
            <button type="button" onClick={() => setShown(shown + PAGE)} className="w-full py-2.5 rounded-xl bg-[#111D30] hover:bg-slate-800 text-sm font-bold text-slate-200 cursor-pointer">
              Ver más
            </button>
          )}
        </>
      )}
      <p className="text-xs text-slate-400">
        {data.since && `Desde el ${dayOf(data.since)}, últimos tres meses como máximo. `}
        {picks.some((p) => !p.isCorrected) && 'Los picks más antiguos llevan el estimado anterior, que salía más alto. '}
        Un pick por partido, con {RULE[order]}. Cierre: la última cuota vista en la hora previa al partido; si la app suele dar mejores cuotas, es buena señal. Se guarda la primera vez que sale, antes del partido, y no se cambia aunque después cambien la cuota o la
        opción. Anulado: el jugador no jugó, el resultado cayó justo en la línea, hubo prórroga en fútbol o ESPN no publicó el dato.
      </p>
    </div>
  );
};
