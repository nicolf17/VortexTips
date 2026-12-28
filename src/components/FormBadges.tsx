import React from 'react';
import { NOT_AVAILABLE } from '../utils/format';

const STYLES = { W: 'bg-emerald-600', D: 'bg-amber-600', L: 'bg-rose-600' };
const LABELS = { W: 'V', D: 'E', L: 'D' };

/** Recent results published by ESPN, most recent first. */
export const FormBadges: React.FC<{ form?: ('W' | 'D' | 'L')[] }> = ({ form = [] }) =>
  form.length === 0 ? (
    <span className="text-slate-400">{NOT_AVAILABLE}</span>
  ) : (
    <span className="inline-flex gap-0.5" title="Resultados recientes, del más nuevo al más antiguo">
      {form.slice(0, 5).map((f, i) => (
        <span
          key={i}
          className={`w-5 h-5 rounded text-[11px] font-bold flex items-center justify-center text-white ${STYLES[f]}`}
        >
          {LABELS[f]}
        </span>
      ))}
    </span>
  );
