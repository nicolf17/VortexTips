import React, { useEffect, useState } from 'react';
import { Match, MatchMarkets, PlayerOdd } from '../types/football';
import { fetchMatchMarkets } from '../services/api';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';

const Box: React.FC<{ title: string; isEmpty: boolean; children: React.ReactNode }> = ({ title, isEmpty, children }) => (
  <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
    <h4 className="font-bold text-white text-sm mb-3">{title}</h4>
    {isEmpty ? <p className="text-xs text-slate-400">{NOT_AVAILABLE}</p> : children}
  </div>
);

const Price: React.FC<{ label: string; odd: number }> = ({ label, odd }) => (
  <div className="bg-[#121c2d] rounded-lg p-2.5 border border-slate-750 text-center min-w-0">
    <div className="text-[11px] text-slate-300 break-words">{label}</div>
    <div className="text-base font-bold text-sky-300 font-mono mt-0.5">{formatOdd(odd)}</div>
  </div>
);

const Players: React.FC<{ players: PlayerOdd[] }> = ({ players }) => (
  <ul className="space-y-1.5 text-xs">
    {players.map((p) => (
      <li key={p.name} className="flex items-center justify-between gap-3 p-2 bg-[#121c2d] rounded-lg">
        <span className="text-slate-200 truncate">{p.name}</span>
        <strong className="font-mono text-sky-300">{formatOdd(p.odd)}</strong>
      </li>
    ))}
  </ul>
);

export const ExtraMarkets: React.FC<{ match: Match }> = ({ match }) => {
  const [markets, setMarkets] = useState<MatchMarkets | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const isUpcoming = match.status === 'SCHEDULED';

  useEffect(() => {
    if (!isUpcoming) return;
    let cancelled = false;
    setState('loading');
    fetchMatchMarkets(match)
      .then((result) => {
        if (cancelled) return;
        setMarkets(result);
        setState('ready');
      })
      .catch(() => !cancelled && setState('error'));
    return () => {
      cancelled = true;
    };
  }, [match.id, isUpcoming]);

  const message = !isUpcoming
    ? 'Los demás mercados solo se muestran antes del partido.'
    : state === 'loading'
      ? 'Cargando más mercados...'
      : state === 'error'
        ? 'No se pudieron cargar los demás mercados.'
        : !markets
          ? 'La casa de apuestas aún no publica más mercados para este partido.'
          : '';
  if (message || !markets) {
    return <p className="text-xs text-slate-300 bg-[#182337] rounded-xl p-4 border border-slate-750">{message}</p>;
  }

  const { btts, corners, doubleChance, scorers, cards, lastUpdated, provider } = markets;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Box title="Ambos equipos anotan" isEmpty={!btts}>
          {btts && (
            <div className="grid grid-cols-2 gap-2">
              <Price label="Sí" odd={btts.yes} />
              <Price label="No" odd={btts.no} />
            </div>
          )}
        </Box>
        <Box title="Doble oportunidad" isEmpty={!doubleChance}>
          {doubleChance && (
            <div className="grid grid-cols-3 gap-2">
              <Price label={`${match.homeTeam.shortName} o empate`} odd={doubleChance.homeOrDraw} />
              <Price label="Sin empate" odd={doubleChance.homeOrAway} />
              <Price label={`${match.awayTeam.shortName} o empate`} odd={doubleChance.awayOrDraw} />
            </div>
          )}
        </Box>
      </div>
      <Box title="Total de córners" isEmpty={corners.length === 0}>
        <table className="w-full text-xs text-center">
          <thead className="text-[11px] text-slate-400">
            <tr>
              <th className="pb-2 text-left font-semibold">Línea</th>
              <th className="pb-2 font-semibold">Más de</th>
              <th className="pb-2 font-semibold">Menos de</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-750 font-mono">
            {corners.map((c) => (
              <tr key={c.line}>
                <td className="py-2 text-left text-slate-200">{c.line}</td>
                <td className="py-2 font-bold text-sky-300">{formatOdd(c.over)}</td>
                <td className="py-2 font-bold text-slate-200">{formatOdd(c.under)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Box title="Marca en cualquier momento" isEmpty={scorers.length === 0}>
          <Players players={scorers} />
        </Box>
        <Box title="Recibe tarjeta" isEmpty={cards.length === 0}>
          <Players players={cards} />
        </Box>
      </div>
      <p className="text-[11px] text-slate-400">
        {provider} (vía ESPN).{' '}
        {lastUpdated
          ? `Última actualización de la casa: ${new Date(lastUpdated).toLocaleString('es-CO', {
              timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
            })} • `
          : ''}
        Verifica la cuota en tu casa de apuestas antes de usarla.
      </p>
    </div>
  );
};
