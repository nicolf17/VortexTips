import React from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';
import { neededPercent, percent, Tally } from '../utils/trends';
import { HitBar } from './Visuals';

export type Venue = 'all' | 'home' | 'away' | 'h2h';

export const countOptions = (counts: number[]) => counts.map((n) => ({ id: String(n), label: `Últimos ${n}` }));
export const VENUES: { id: Venue; label: string }[] = [
  { id: 'all', label: 'Casa y fuera' },
  { id: 'home', label: 'Solo en casa' },
  { id: 'away', label: 'Solo fuera' },
  { id: 'h2h', label: 'Entre ellos' },
];
export const otherVenue: Record<Venue, Venue> = { all: 'all', home: 'away', away: 'home', h2h: 'h2h' };

export const Dropdown = <T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) => (
  <label className="block min-w-0">
    <span className="block text-xs text-slate-400 mb-1">{label}</span>
    <span className="relative block">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full appearance-none truncate bg-[#19283E] border border-transparent hover:border-slate-600 rounded-lg pl-3 pr-8 py-2.5 text-sm font-semibold text-white cursor-pointer focus:outline-none focus:border-sky-500"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    </span>
  </label>
);

export const Chips = <T extends string | number>({ label, options, value, onChange }: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {options.map((o) => (
      <button
        key={o.id}
        type="button"
        aria-pressed={value === o.id}
        onClick={() => onChange(o.id)}
        className={`px-3.5 py-2 rounded-lg text-sm font-semibold border cursor-pointer ${
          value === o.id
            ? 'bg-[#0f2442] text-sky-100 border-sky-500/70'
            : 'bg-[#19283E] text-slate-300 border-transparent hover:text-white hover:bg-slate-800'
        }`}
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const LineStepper: React.FC<{ line: number; onChange: (v: number) => void; children?: React.ReactNode }> = ({ line, onChange, children }) => {
  const button = 'p-2.5 rounded-lg bg-[#19283E] text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer';
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-bold text-white mr-1">Línea</span>
        <button type="button" aria-label="Bajar línea" disabled={line <= 0.5} onClick={() => onChange(Math.max(0.5, line - 1))} className={button}>
          <Minus className="w-4 h-4" />
        </button>
        <span className="text-2xl font-bold text-white w-16 text-center" aria-live="polite">{line}</span>
        <button type="button" aria-label="Subir línea" onClick={() => onChange(line + 1)} className={button}>
          <Plus className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  );
};

export const oneDecimal = (v: number | null) => (v === null ? NOT_AVAILABLE : v.toFixed(1));
export const tallyText = (t: Tally) => (t.games ? `${t.hits} de ${t.games} (${percent(t)}%)` : NOT_AVAILABLE);

interface Played {
  opponentId: string;
  isHome: boolean;
  h2hOnly: boolean;
}
export const select = <G extends Played>(list: G[], venue: Venue, count: number, rivalId?: string): G[] =>
  list
    .filter((g) => (venue === 'h2h' ? g.opponentId === rivalId : !g.h2hOnly && (venue === 'all' || g.isHome === (venue === 'home'))))
    .slice(0, count);

export const Heading: React.FC<{ title: string; t: Tally; line: number; avg: number | null }> = ({ title, t, line, avg }) => (
  <div>
    <h4 className="font-bold text-white text-base">{title}</h4>
    <p className="text-sm text-slate-300 mt-0.5">
      Más de {line}: <strong className="text-white">{tallyText(t)}</strong> • Promedio <strong className="text-white">{oneDecimal(avg)}</strong>
    </p>
  </div>
);

/** A side of a market: the record of each team, both together, and what the odd needs. */
export const MarketSide: React.FC<{
  title: string;
  rows?: { label: string; t: Tally }[];
  t: Tally;
  odd: number | null;
  totalLabel?: string;
  children?: React.ReactNode;
}> = ({ title, rows = [], t, odd, totalLabel = 'Los dos juntos', children }) => (
  <div className="bg-[#121c2d] rounded-xl p-4 space-y-2">
    <div className="flex items-baseline justify-between gap-3">
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="text-xs text-slate-300 text-right">
        {odd ? <>Cuota <strong className="text-white">{formatOdd(odd)}</strong>, necesita {neededPercent(odd)}%</> : `Cuota: ${NOT_AVAILABLE.toLowerCase()}`}
      </p>
    </div>
    <HitBar tally={t} odd={odd} />
    <dl className="text-xs space-y-1">
      {rows.map((r) => (
        <div key={r.label} className="flex justify-between gap-3 text-slate-300">
          <dt className="truncate">{r.label}</dt>
          <dd className="shrink-0">{tallyText(r.t)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 text-sm font-bold text-white">
        <dt>{totalLabel}</dt>
        <dd className="shrink-0">{tallyText(t)}</dd>
      </div>
    </dl>
    {children}
  </div>
);
