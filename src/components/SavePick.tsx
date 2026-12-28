import React, { useState } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { SavedPick } from '../types/football';
import { neededPercent, Tally } from '../utils/trends';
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

const parse = (text: string): number | null => {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const samePick = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);

/** Saves a selection with the odd of the user's own bookmaker. */
export const SavePick: React.FC<SavePickProps> = ({ match, selection, tally, odd, source, store }) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [oddText, setOddText] = useState<string>('');
  const [stakeText, setStakeText] = useState<string>('');

  if (match.status !== 'SCHEDULED') return null;
  if (store.picks.some((p) => p.matchId === match.id && samePick(p.selection, selection))) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-300 py-1.5">
        <Check className="w-3.5 h-3.5 text-emerald-400" /> Guardado en Picks
      </span>
    );
  }
  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          setOddText(odd ? odd.toFixed(2) : '');
          setIsOpen(true);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-500/50 bg-[#0e2747] hover:bg-[#153866] text-sky-100 text-xs font-semibold cursor-pointer"
      >
        <BookmarkPlus className="w-3.5 h-3.5" /> Guardar pick
      </button>
    );
  }

  const myOdd = parse(oddText);
  const isValidOdd = oddText.trim() === '' || (myOdd !== null && myOdd > 1);
  const input = 'w-24 px-2 py-1.5 rounded-lg bg-[#0f1725] border border-slate-600 text-white text-sm focus:outline-none focus:border-sky-500';
  return (
    <form
      className="flex flex-wrap items-end gap-3 text-xs text-slate-300 w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (!isValidOdd) return;
        store.add({
          match, selection, source,
          label: labelOf(selection, match.homeTeam.name, match.awayTeam.name),
          hits: tally.hits, games: tally.games, odd: myOdd, stake: parse(stakeText),
        });
        setIsOpen(false);
      }}
    >
      <label className="space-y-1">
        <span className="block">Tu cuota</span>
        <input inputMode="decimal" autoFocus value={oddText} onChange={(e) => setOddText(e.target.value)} className={input} placeholder="1.80" />
      </label>
      <label className="space-y-1">
        <span className="block">Valor apostado (opcional)</span>
        <input inputMode="decimal" value={stakeText} onChange={(e) => setStakeText(e.target.value)} className={input} />
      </label>
      <button type="submit" disabled={!isValidOdd} className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold cursor-pointer">
        Guardar
      </button>
      <button type="button" onClick={() => setIsOpen(false)} className="px-2 py-2 text-slate-400 hover:text-white cursor-pointer">
        Cancelar
      </button>
      <span className="w-full text-slate-400" role="status">
        {!isValidOdd
          ? 'La cuota debe ser mayor que 1.'
          : myOdd
            ? `Con ${myOdd.toFixed(2)} necesitas acertar el ${neededPercent(myOdd)}% de las veces para no perder.`
            : 'Escribe la cuota de tu casa de apuestas para medir tus resultados.'}
      </span>
    </form>
  );
};
