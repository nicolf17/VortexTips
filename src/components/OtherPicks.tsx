import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { PickArgument, SavedPick } from '../types/football';
import { PickMatch, PicksStore } from '../utils/usePicks';
import { CandidateFacts } from './AiPicks';
import { Estimate } from './FeaturedParts';
import { PickCase } from './PickCase';
import { SavePick } from './SavePick';

export interface OtherPick {
  id: string;
  heading: React.ReactNode;
  label: string;
  match: PickMatch;
  selection: SavedPick['selection'];
  pick: { hits: number; games: number; odd: number | null; estimate: number; ev: number; argument?: PickArgument };
  onOpen: () => void;
}

/** The options after the featured one. On phones they stay closed so the matches are close. */
export const OtherPicks: React.FC<{ items: OtherPick[]; store: PicksStore }> = ({ items, store }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  return (
    <div className="border-t lg:border-t-0 lg:border-l border-slate-750">
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className="lg:hidden w-full py-3 text-sm font-semibold text-slate-200 cursor-pointer">
        {isOpen ? 'Ocultar otras opciones' : `Ver otras opciones (${items.length})`}
      </button>
      <ul className={`${isOpen ? '' : 'hidden'} lg:block divide-y divide-slate-750`}>
        {items.map((o) => (
          <li key={o.id} className="px-4 sm:px-5 py-3 space-y-2">
            <div>
              {o.heading}
              <p className="mt-1 text-sm font-bold text-white">{o.label}</p>
              <CandidateFacts candidate={o.pick} />
              <Estimate pick={o.pick} />
              {o.pick.argument && (
                <details className="mt-1.5">
                  <summary className="text-xs font-bold text-sky-300 cursor-pointer">Ver argumento</summary>
                  <PickCase argument={o.pick.argument} />
                </details>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SavePick match={o.match} selection={o.selection} tally={o.pick} odd={o.pick.odd} source="manual" store={store} />
              <button type="button" onClick={o.onOpen} aria-label={`Ver partido: ${o.label}`} className="flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer">
                Ver partido <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
