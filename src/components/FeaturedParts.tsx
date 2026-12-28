import React from 'react';

export type Order = 'value' | 'likely';
export const ORDERS: { id: Order; label: string; title: string }[] = [
  { id: 'value', label: 'Mejor valor (EV)', title: 'El mejor valor del día' },
  { id: 'likely', label: 'Más probable', title: 'Lo más probable del día' },
];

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
