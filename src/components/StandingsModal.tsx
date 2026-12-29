import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { StandingsGroup } from '../types/football';
import { fetchStandings } from '../services/api';
import { NOT_AVAILABLE } from '../utils/format';
import { useFullPage } from '../utils/useFullPage';

interface StandingsModalProps {
  league: { slug: string; name: string };
  onClose: () => void;
}

export const StandingsModal: React.FC<StandingsModalProps> = ({ league, onClose }) => {
  const [groups, setGroups] = useState<StandingsGroup[] | null>(null);
  const [hasFailed, setHasFailed] = useState<boolean>(false);
  useFullPage(onClose);

  useEffect(() => {
    let cancelled = false;
    fetchStandings(league.slug)
      .then((g) => !cancelled && setGroups(g))
      .catch(() => !cancelled && setHasFailed(true));
    return () => {
      cancelled = true;
    };
  }, [league.slug]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Clasificación de ${league.name}`}
        className="bg-[#141d2e] rounded-2xl border border-slate-750 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-750 flex items-center justify-between gap-3 bg-[#0f1725]">
          <h2 className="font-bold text-white text-base">Clasificación • {league.name}</h2>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-3 sm:p-4 overflow-y-auto space-y-5">
          {hasFailed && <p className="text-sm text-amber-200">No se pudo cargar la clasificación.</p>}
          {!hasFailed && !groups && <p className="text-sm text-slate-300">Cargando...</p>}
          {groups?.length === 0 && (
            <p className="text-sm text-slate-300">Clasificación: {NOT_AVAILABLE.toLowerCase()}.</p>
          )}
          {groups?.map((group) => (
            <div key={group.name}>
              {groups.length > 1 && <h3 className="text-sm font-bold text-sky-300 mb-2">{group.name}</h3>}
              <table className="w-full text-xs sm:text-sm text-center">
                <thead className="text-slate-400 border-b border-slate-750">
                  <tr>
                    <th className="p-2 w-8">#</th>
                    <th className="p-2 text-left">Equipo</th>
                    <th className="p-2" title="Partidos jugados">PJ</th>
                    <th className="p-2 hidden sm:table-cell" title="Ganados">G</th>
                    <th className="p-2 hidden sm:table-cell" title="Empatados">E</th>
                    <th className="p-2 hidden sm:table-cell" title="Perdidos">P</th>
                    <th className="p-2" title="Goles a favor y en contra">Goles</th>
                    <th className="p-2" title="Puntos">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 tabular-nums">
                  {group.rows.map((r) => (
                    <tr key={r.team}>
                      <td className="p-2 text-slate-400">{r.rank ?? '–'}</td>
                      <td className="p-2 text-left font-semibold text-white">{r.team}</td>
                      <td className="p-2">{r.played ?? '–'}</td>
                      <td className="p-2 hidden sm:table-cell">{r.wins ?? '–'}</td>
                      <td className="p-2 hidden sm:table-cell">{r.draws ?? '–'}</td>
                      <td className="p-2 hidden sm:table-cell">{r.losses ?? '–'}</td>
                      <td className="p-2 whitespace-nowrap">{r.goalsFor ?? '–'}:{r.goalsAgainst ?? '–'}</td>
                      <td className="p-2 font-bold text-sky-300">{r.points ?? '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
