import React from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { SavedPick } from '../types/football';
import { Tally } from '../utils/trends';
import { labelOf, PickMatch, PicksStore } from '../utils/usePicks';

type Selection = SavedPick['selection'];

interface SavePickProps {
  match: PickMatch;
  selection: Selection;
  tally: Tally;
  odd: number | null;
  source: SavedPick['source'];
  store: PicksStore;
}

const samePick = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);

/** Saves a selection in one tap, with the published odd. */
export const SavePick: React.FC<SavePickProps> = ({ match, selection, tally, odd, source, store }) => {
  if (match.status !== 'SCHEDULED') return null;
  if (store.picks.some((p) => p.matchId === match.id && samePick(p.selection, selection))) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-300 py-1.5">
        <Check className="w-3.5 h-3.5 text-emerald-400" /> Guardado en Picks
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() =>
        store.add({
          match, selection, source, odd,
          label: labelOf(selection, match.homeTeam.name, match.awayTeam.name),
          hits: tally.hits, games: tally.games, stake: null,
        })
      }
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/50 bg-[#0e2747] hover:bg-[#153866] text-sky-100 text-xs font-semibold cursor-pointer"
    >
      <BookmarkPlus className="w-3.5 h-3.5" /> Guardar pick
    </button>
  );
};
