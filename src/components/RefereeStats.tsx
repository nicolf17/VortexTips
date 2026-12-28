import React, { useEffect, useState } from 'react';
import { LeagueReferees } from '../types/football';
import { fetchReferees } from '../services/api';
import { formatStat, NOT_AVAILABLE } from '../utils/format';

/** Cards and fouls per referee in the latest matches of a league. */
export const RefereeStats: React.FC<{ leagueSlug: string; assigned?: string }> = ({ leagueSlug, assigned }) => {
  const [data, setData] = useState<LeagueReferees | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError('');
    fetchReferees(leagueSlug)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [leagueSlug]);

  if (error) return <p role="alert" className="text-sm text-amber-200">{error}</p>;
  if (!data) return <p className="text-sm text-slate-300">Contando tarjetas de los últimos partidos. La primera vez puede tardar un minuto...</p>;
  if (data.matches === 0) return <p className="text-sm text-slate-300">Tarjetas y faltas de esta liga: {NOT_AVAILABLE.toLowerCase()}.</p>;

  const mine = data.referees.find((r) => r.name === assigned);
  const tiles = mine || data;
  const date = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric' }) : NOT_AVAILABLE;
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-slate-300 mb-2">
          {mine ? `${mine.name}, ${mine.matches} partidos` : `Promedio de la liga, últimos ${data.matches} partidos`}
        </p>
        <dl className="grid grid-cols-2 gap-3 text-center max-w-sm">
          {[['Amarillas por partido', tiles.yellowAvg], ['Faltas por partido', tiles.foulsAvg]].map(([label, value]) => (
            <div key={String(label)} className="bg-[#121c2d] p-3 rounded-xl border border-slate-750">
              <dt className="text-[11px] text-slate-400">{label}</dt>
              <dd className="text-lg font-bold text-white mt-0.5">{formatStat(value as number | null)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {data.referees.length === 0 ? (
        <p className="text-sm text-slate-300">Árbitros de esta liga: {NOT_AVAILABLE.toLowerCase()}.</p>
      ) : (
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-xs text-center">
            <thead className="text-[11px] text-slate-400 sticky top-0 bg-[#182337]">
              <tr>
                <th className="p-2 text-left font-semibold">Árbitro</th>
                <th className="p-2 font-semibold">Partidos</th>
                <th className="p-2 font-semibold">Amarillas</th>
                <th className="p-2 font-semibold">Faltas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-750 tabular-nums">
              {data.referees.map((r) => (
                <tr key={r.name} className={r.name === assigned ? 'bg-[#0f2442]' : ''}>
                  <td className="p-2 text-left font-semibold text-white">{r.name}</td>
                  <td className="p-2 text-slate-300">{r.matches}</td>
                  <td className="p-2 text-white">{formatStat(r.yellowAvg)}</td>
                  <td className="p-2 text-white">{formatStat(r.foulsAvg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-[11px] text-slate-400">
        {data.referees.length > 0 &&
          `La tabla de árbitros cubre del ${date(data.refereesFrom)} al ${date(data.refereesTo)}, los últimos partidos donde ESPN publicó el árbitro. `}
        Con menos de 5 partidos, un promedio dice poco.
      </p>
    </div>
  );
};
