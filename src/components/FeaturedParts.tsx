import React from 'react';
import { SavedPick } from '../types/football';

export type Order = 'value' | 'likely';
export const ORDERS: { id: Order; label: string; title: string }[] = [
  { id: 'value', label: 'Mejor valor (EV)', title: 'El mejor valor del día' },
  { id: 'likely', label: 'Más probable', title: 'Lo más probable del día' },
];

/** What the mini chart needs to know about a market. */
export function chartOf(s: SavedPick['selection']): { line: number; side: 'over' | 'under'; isYesNo: boolean } {
  if (s.kind === 'btts') return { line: 0.5, side: s.side === 'yes' ? 'over' : 'under', isYesNo: true };
  const line = 'line' in s ? s.line : 0;
  const side = 'side' in s && s.side === 'under' ? 'under' : 'over';
  return { line, side, isYesNo: line === 0.5 && side === 'under' };
}

/** Estimated chance and expected value of a featured pick. */
export const Estimate: React.FC<{ pick: { estimate: number; ev: number } }> = ({ pick }) => (
  <span className="block text-xs text-slate-300">
    Estimado <strong className="text-white">{Math.round(pick.estimate * 100)}%</strong> • EV{' '}
    <strong className="text-emerald-300">+{(pick.ev * 100).toFixed(1)}%</strong>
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
