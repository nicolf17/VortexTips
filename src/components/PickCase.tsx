import React from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import type { PickArgument } from '../types/football';
import { getLocalizedTeamName } from '../utils/localization';

/** Why a pick of the day is worth it: recent games one by one, reasons, and what goes against it. */
export const PickCase: React.FC<{ argument?: PickArgument; risk?: string }> = ({ argument: a, risk }) => {
  if (!a) return risk ? <p className="text-xs text-amber-200 mt-1">En contra: {risk}</p> : null;
  return (
    <details className="mt-2 group">
      <summary className="flex items-center gap-1 w-fit text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
        <span className="group-open:hidden">Ver argumento</span><span className="hidden group-open:inline">Ocultar argumento</span>
      </summary>
    <div className="mt-2 space-y-3 text-sm text-slate-200 leading-relaxed">
      <p>{a.intro}</p>
      {a.latest.filter((l) => l.games.length > 0).map((l) => (
        <div key={l.title}>
          <p className="text-xs font-bold text-slate-300">{l.title}</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {l.games.map((g, i) => (
              <li key={i} className="flex items-center gap-1 rounded-lg bg-[#0f1725] px-2 py-1 text-xs text-slate-300">
                {getLocalizedTeamName(g.rival)}: <strong className="text-white tabular-nums">{g.value}</strong>
                {g.isHit === true && <Check className="w-3.5 h-3.5 text-emerald-400" aria-label="se cumplió" />}
                {g.isHit === false && <X className="w-3.5 h-3.5 text-rose-400" aria-label="no se cumplió" />}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {a.reasons.length > 0 && (
        <div>
          <p className="text-xs font-bold text-emerald-300">A favor</p>
          <ul className="mt-1 list-disc pl-4 space-y-1">{a.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {a.against.length > 0 && (
        <div>
          <p className="text-xs font-bold text-amber-200">En contra</p>
          <ul className="mt-1 list-disc pl-4 space-y-1">{a.against.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
      {a.closing && <p>{a.closing}</p>}
    </div>
    </details>
  );
};
