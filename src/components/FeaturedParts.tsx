import React from 'react';
import { BetanoPrice, SavedPick } from '../types/football';
import { RESULT_GROUPS } from '../utils/history';
import { minimumOdd } from '../utils/trends';

export type Order = 'value' | 'likely';
const ORDERS: { id: Order; label: string }[] = [
  { id: 'value', label: 'Mejor valor (EV)' },
  { id: 'likely', label: 'Más probable' },
];

/** What the mini chart needs to know about a market. */
export function chartOf(s: SavedPick['selection']): { line: number; side: 'over' | 'under'; isYesNo: boolean } {
  if (s.kind === 'btts') return { line: 0.5, side: s.side === 'yes' ? 'over' : 'under', isYesNo: true };
  const line = 'line' in s ? s.line : 0;
  const side = 'side' in s && s.side === 'under' ? 'under' : 'over';
  return { line, side, isYesNo: line === 0.5 && side === 'under' };
}

const clockTime = (at: number) => new Date(at).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });

const BetanoLine: React.FC<{ price: BetanoPrice; minimum: number }> = ({ price, minimum }) => {
  if (price.odd === null) return <span className="block mt-1 text-sm text-slate-400">Betano no tenía esta línea a las {clockTime(price.at)}</span>;
  const isEnough = price.odd >= minimum;
  return (
    <span className={`block mt-1 text-sm ${isEnough ? 'text-emerald-300' : 'text-slate-300'}`}>
      Betano paga <strong>{price.odd.toFixed(2)}</strong>{isEnough ? ' ✓ Supera la mínima' : ', no llega a la mínima'}
      <span className="text-xs text-slate-400"> • {clockTime(price.at)}</span>
    </span>
  );
};

/** Estimated chance and expected value of a featured pick, and what the user's own bookmaker has to pay. */
export const Estimate: React.FC<{ pick: { estimate: number; ev: number; betano?: BetanoPrice } }> = ({ pick }) => (
  <span className="block text-xs text-slate-300">
    Estimado <strong className="text-white">{Math.round(pick.estimate * 100)}%</strong> • EV{' '}
    <strong className={pick.ev > 0 ? 'text-emerald-300' : 'text-white'}>{pick.ev > 0 ? '+' : ''}{(pick.ev * 100).toFixed(1)}%</strong>
    <span className="block mt-1 text-sm text-slate-200">
      Apuesta solo si tu casa paga <strong className="text-sky-200">{minimumOdd(pick.estimate).toFixed(2)}</strong> o más
    </span>
    {pick.betano && <BetanoLine price={pick.betano} minimum={minimumOdd(pick.estimate)} />}
  </span>
);

export const OrderSwitch: React.FC<{ value: Order; onChange: (o: Order) => void }> = ({ value, onChange }) => (
  <div role="group" aria-label="Ordenar por" className="flex gap-1 p-1 rounded-lg bg-[#0f1725]">
    {ORDERS.map((o) => (
      <button
        key={o.id}
        type="button"
        aria-pressed={value === o.id}
        onClick={() => onChange(o.id)}
        className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${value === o.id ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

/** Won, lost or void, and pending, each with how many there are. */
export const ResultTabs: React.FC<{ value: string; counts: Record<string, number>; onChange: (id: string) => void }> = ({ value, counts, onChange }) => (
  <div role="group" aria-label="Resultado" className="flex gap-1 p-1 rounded-lg bg-[#0f1725]">
    {RESULT_GROUPS.map((g) => (
      <button
        key={g.id}
        type="button"
        aria-pressed={g.id === value}
        onClick={() => onChange(g.id)}
        className={`flex-auto px-2 py-1.5 rounded-md text-xs font-bold cursor-pointer ${g.id === value ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
      >
        {g.label} ({counts[g.id]})
      </button>
    ))}
  </div>
);

/** Until one is chosen, the first with picks. */
export const shownGroup = (chosen: string | null, counts: Record<string, number>) =>
  RESULT_GROUPS.find((g) => (chosen ? g.id === chosen : counts[g.id] > 0)) ?? RESULT_GROUPS[0];

/** When the oldest odds on screen were read. */
export const oddsTime = (at?: number | null): string =>
  at ? `Cuotas leídas a las ${clockTime(at)}. ` : '';

/** Which picks are shown in each order. */
export const RULE: Record<Order, string> = {
  value: 'un registro reciente mejor que lo que pide la cuota',
  likely: 'un registro reciente mejor que lo que pide la cuota y alta probabilidad',
};

/** Why an NBA day may have few picks or none. */
export const noPlayerOdds = (games = 0): string =>
  games > 0 ? `Aún no hay cuotas de jugadores en ${games} ${games === 1 ? 'partido' : 'partidos'} de NBA: se publican más cerca del juego y de ahí sale la mayoría de los picks.` : '';
