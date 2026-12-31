import React, { useState } from 'react';
import { Check, Clock, Minus, Trash2, X } from 'lucide-react';
import { PickStatus, SavedPick } from '../types/football';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';
import { average } from '../utils/trends';
import { PicksStore } from '../utils/usePicks';
import { TrackedMatch } from '../utils/alerts';
import { kickoffAt } from '../utils/dateUtils';
import { RESULT_GROUPS } from '../utils/history';
import { ResultTabs, shownGroup } from './FeaturedParts';
import { TrackingPanel } from './TrackingPanel';

const STATUS: Record<PickStatus, { label: string; icon: React.ReactNode; style: string }> = {
  PENDING: { label: 'Pendiente', icon: <Clock className="w-3.5 h-3.5" />, style: 'text-slate-200 border-slate-600 bg-slate-800' },
  WON: { label: 'Ganado', icon: <Check className="w-3.5 h-3.5" />, style: 'text-emerald-200 border-emerald-700 bg-emerald-950/60' },
  LOST: { label: 'Perdido', icon: <X className="w-3.5 h-3.5" />, style: 'text-rose-200 border-rose-700 bg-rose-950/60' },
  VOID: { label: 'Anulado', icon: <Minus className="w-3.5 h-3.5" />, style: 'text-slate-300 border-slate-600 bg-slate-800' },
};

export const StatusBadge: React.FC<{ status: PickStatus }> = ({ status }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-bold shrink-0 ${STATUS[status].style}`}>
    {STATUS[status].icon} {STATUS[status].label}
  </span>
);

const money = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString('es-CO', { maximumFractionDigits: 2 })}`;

function summarize(picks: SavedPick[]) {
  const decided = picks.filter((p) => p.status === 'WON' || p.status === 'LOST');
  const won = decided.filter((p) => p.status === 'WON').length;
  const withOdd = decided.filter((p) => p.odd);
  const needed = average(withOdd.map((p) => 100 / p.odd!));
  const wonWithOdd = withOdd.filter((p) => p.status === 'WON').length;
  // One unit on each pick, like the history of the app
  const profit = withOdd.reduce((sum, p) => sum + (p.status === 'WON' ? p.odd! - 1 : -1), 0);
  return { decided: decided.length, won, needed, withOdd: withOdd.length, wonWithOdd, profit };
}

export const Tile: React.FC<{ label: string; value: string; note: string }> = ({ label, value, note }) => (
  <div className="bg-[#111D30] rounded-xl border border-slate-750 p-4">
    <p className="text-xs text-slate-400">{label}</p>
    <p className="text-xl font-bold text-white mt-1">{value}</p>
    <p className="text-xs text-slate-400 mt-1">{note}</p>
  </div>
);

export const PicksModule: React.FC<{ store: PicksStore; onOpenMatches: () => void; onOpenTracked: (m: TrackedMatch) => void; openError: string; isInAccount: boolean }> = ({ store, onOpenMatches, onOpenTracked, openError, isInAccount }) => {
  const { picks, remove, setStatus } = store;
  const s = summarize(picks);
  const [chosen, setChosen] = useState<string | null>(null);
  const counts = Object.fromEntries(RESULT_GROUPS.map((g) => [g.id, picks.filter((p) => g.statuses.includes(p.status)).length]));
  const group = shownGroup(chosen, counts);
  const startOf = (p: SavedPick) => kickoffAt(p.dateKey, p.kickoffTime) ?? 0;
  // The latest first, but the pending ones in the order they are played
  const listed = picks.filter((p) => group.statuses.includes(p.status)).sort((a, b) => (startOf(b) - startOf(a)) * (group.id === 'pending' ? -1 : 1));
  const sources = (['ia', 'manual'] as const)
    .map((source) => ({ source, ...summarize(picks.filter((p) => p.source === source)) }))
    .filter((x) => x.decided > 0);

  return (
    <div className="space-y-4 w-full max-w-4xl mx-auto">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-white">Mis picks</h2>
        <p className="text-sm text-slate-300 mt-1">
          Se marcan solos al terminar el partido, mientras la app esté abierta. {isInAccount ? 'Se guardan en tu cuenta.' : 'Se guardan en este navegador.'}
        </p>
      </div>

      {openError && <p role="alert" className="rounded-xl bg-[#141f33] px-4 py-3 text-sm text-amber-200">{openError}</p>}
      <TrackingPanel onOpen={onOpenTracked} />

      <h3 className="font-bold text-white text-base pt-2">Resultados</h3>
      {picks.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#111D30] border border-slate-750 text-center text-sm text-slate-300 space-y-3">
          <p>Aún no guardas picks. Abre un partido por jugar y toca “Guardar pick” en Tendencias.</p>
          <button type="button" onClick={onOpenMatches} className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white font-bold text-xs cursor-pointer">
            Ver partidos
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Tile
              label="Aciertos"
              value={s.decided ? `${s.won} de ${s.decided} (${Math.round((s.won / s.decided) * 100)}%)` : 'Sin resultados'}
              note={`${picks.filter((p) => p.status === 'PENDING').length} pendientes`}
            />
            <Tile
              label="Lo que piden tus cuotas"
              value={s.needed === null ? NOT_AVAILABLE : `${Math.round(s.needed)}%`}
              note={s.needed === null ? 'Falta un resultado con cuota' : `Llevas ${Math.round((s.wonWithOdd / s.withOdd) * 100)}% en ${s.withOdd} con cuota`}
            />
            <Tile
              label="Balance apostando 1 a cada pick"
              value={s.withOdd ? `${money(s.profit)} unidades` : NOT_AVAILABLE}
              note={s.withOdd ? `${money((s.profit / s.withOdd) * 100)}% de lo apostado` : 'Falta un resultado con cuota'}
            />
          </div>
          {sources.length > 0 && (
            <p className="text-sm text-slate-300">
              {sources.map((x) => `${x.source === 'ia' ? 'Picks de la IA' : 'Tus picks'}: ${x.won} de ${x.decided}`).join(' • ')}
              {s.decided < 50 && '. Con menos de 50 resultados, la suerte todavía pesa mucho.'}
            </p>
          )}
          <ResultTabs value={group.id} counts={counts} onChange={setChosen} />
          {listed.length === 0 && <p className="p-6 rounded-xl bg-[#111D30] text-center text-sm text-slate-300">No hay picks en este grupo.</p>}
          <ul className="space-y-2">
            {listed.map((p) => {
              return (
                <li key={p.id} className="bg-[#111D30] rounded-xl border border-slate-750 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-white text-sm">{p.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {p.homeName} vs {p.awayName} • {p.dateKey.split('-').reverse().join('/')}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-xs text-slate-300">
                    Cuota {p.odd ? formatOdd(p.odd) : NOT_AVAILABLE.toLowerCase()}
                    {p.stake ? ` • Apostado ${p.stake.toLocaleString('es-CO')}` : ''} • Historial al guardar: {p.hits} de {p.games}
                    {p.source === 'ia' && ' • Sugerido por la IA'}
                  </p>
                  {p.note && p.status === 'PENDING' && <p className="text-xs text-amber-200">{p.note}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="text-slate-400 flex items-center gap-2">
                      Resultado
                      <select
                        value={p.status}
                        onChange={(e) => setStatus(p.id, e.target.value as PickStatus)}
                        className="bg-[#19283E] border border-slate-700 rounded-lg px-2 py-1.5 text-white cursor-pointer"
                      >
                        {(Object.keys(STATUS) as PickStatus[]).map((k) => (
                          <option key={k} value={k}>{STATUS[k].label}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => window.confirm(`¿Borrar el pick "${p.label}"?`) && remove(p.id)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Borrar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};
