import React from 'react';
import { Match } from '../types/football';
import { NOT_AVAILABLE } from '../utils/format';

export const H2HList: React.FC<{ items?: Match['h2h']; isLoading: boolean }> = ({ items = [], isLoading }) => {
  if (items.length === 0) {
    return <div className="text-slate-400 text-xs py-1">{isLoading ? 'Cargando...' : NOT_AVAILABLE}</div>;
  }
  return (
    <ul className="space-y-2 text-xs">
      {items.map((g, i) => (
        <li
          key={i}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 p-2.5 bg-[#121c2d] rounded-lg border border-slate-800"
        >
          <span className="text-slate-400 text-[11px] shrink-0">{g.date}</span>
          <span className="text-slate-200 sm:text-right">
            <span className={g.winner === 'home' ? 'font-bold text-white' : ''}>{g.home}</span>
            <strong className="font-mono text-sky-300 mx-2">{g.score}</strong>
            <span className={g.winner === 'away' ? 'font-bold text-white' : ''}>{g.away}</span>
          </span>
        </li>
      ))}
    </ul>
  );
};
