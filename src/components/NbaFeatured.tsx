import React, { useEffect, useState } from 'react';
import { ChevronRight, Flame } from 'lucide-react';
import { NbaDayPick, NbaDayPicks, NbaGame } from '../types/nba';
import { fetchNbaDayPicks } from '../services/api';
import { pairColors } from '../utils/teamColors';
import { nbaPickMatch, PicksStore } from '../utils/usePicks';
import { CandidateFacts } from './AiPicks';
import { SavePick } from './SavePick';
import { ColorBand, MiniBars, PlayerPhoto, TeamCrest } from './Visuals';

type Order = 'value' | 'likely';
const OTHERS_SHOWN = 3;
const ORDERS: { id: Order; label: string; title: string }[] = [
  { id: 'value', label: 'Mejor valor (EV)', title: 'El mejor valor del día' },
  { id: 'likely', label: 'Más probable', title: 'Lo más probable del día' },
];

const percentText = (v: number) => `${Math.round(v * 100)}%`;
const evText = (v: number) => `+${(v * 100).toFixed(1)}%`;
const gameText = (g: NbaGame) => `${g.away.name} en casa de ${g.home.name} • ${g.kickoffTime}`;

const Estimate: React.FC<{ pick: NbaDayPick }> = ({ pick }) => (
  <p className="text-xs text-slate-300">
    Estimado <strong className="text-white">{percentText(pick.estimate)}</strong> • EV <strong className="text-emerald-300">{evText(pick.ev)}</strong>
  </p>
);

/** Best market of the day among the upcoming games, by expected value or by estimated chance. */
export const NbaFeatured: React.FC<{ date: string; games: NbaGame[]; onOpen: (id: string) => void; store: PicksStore }> = ({
  date, games, onOpen, store,
}) => {
  const [data, setData] = useState<NbaDayPicks | null>(null);
  const [error, setError] = useState<string>('');
  const [order, setOrder] = useState<Order>('value');
  const [showsOthers, setShowsOthers] = useState<boolean>(false); // on phones the games stay close
  const canReview = games.some((g) => g.status === 'SCHEDULED' && g.odds.total);

  useEffect(() => {
    if (!canReview) return;
    let cancelled = false;
    setError('');
    fetchNbaDayPicks(date)
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [date, canReview]);

  if (!canReview) return null;
  // A game that has already started is no longer a pick
  const picks = (data?.[order] || []).flatMap((pick) => {
    const game = games.find((g) => g.id === pick.gameId && g.status === 'SCHEDULED');
    return game ? [{ pick, game }] : [];
  });

  if (picks.length === 0) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-[#141f33] px-4 py-3.5 text-sm text-slate-300">
        <Flame className={`w-4 h-4 text-sky-400 shrink-0 ${!data && !error ? 'animate-pulse' : ''}`} />
        {error || (data ? 'Ningún mercado revisado tiene valor a favor.' : 'Buscando la mejor opción del día. La primera vez puede tardar un minuto; ya puedes abrir los partidos.')}
      </p>
    );
  }

  const [{ pick, game }, ...others] = picks;
  const colors = pairColors(game.home, game.away);
  const s = pick.selection;
  const [line, side] = s.market === 'player' || s.market === 'total' ? [s.line, s.side] : [0, 'over' as const];

  return (
    <section aria-label="Tendencia destacada" className="rounded-2xl bg-[#141f33] overflow-hidden">
      <ColorBand colors={colors} />
      <div className={others.length > 0 ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px]' : ''}>
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-sky-200">
              <Flame className="w-4 h-4 text-sky-400" /> {ORDERS.find((o) => o.id === order)!.title}
            </h3>
            <div role="group" aria-label="Ordenar por" className="flex gap-1 p-1 rounded-lg bg-[#0f1725]">
              {ORDERS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={order === o.id}
                  onClick={() => setOrder(o.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${order === o.id ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 md:items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                {s.market === 'player' ? (
                  <PlayerPhoto key={s.playerId} playerId={s.playerId} name={s.playerName} className="w-16 h-16" />
                ) : (
                  <>
                    <TeamCrest key={game.home.id} src={game.home.logo} color={colors[0]} fallback={game.home.name.slice(0, 3)} />
                    <TeamCrest key={game.away.id} src={game.away.logo} color={colors[1]} fallback={game.away.name.slice(0, 3)} />
                  </>
                )}
                <p className="min-w-0 text-sm text-slate-300 leading-snug">
                  {pick.team && <span className="block font-semibold text-white">{pick.team}</span>}
                  {gameText(game)}
                </p>
              </div>
              <p className="mt-4 mb-1.5 text-xl sm:text-2xl font-extrabold text-white leading-tight">{pick.label}</p>
              <CandidateFacts candidate={pick} />
              <Estimate pick={pick} />
              {pick.risk && <p className="text-xs text-amber-200 mt-1">En contra: {pick.risk}</p>}
            </div>
            <div className="flex gap-5 min-w-0">
              {pick.parts.map((p) => <MiniBars key={`${pick.id}${p.label}`} label={p.label} values={p.values} line={line} side={side} isYesNo={line === 0.5 && side === 'under'} />)}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SavePick key={pick.id} match={nbaPickMatch(game)} selection={s} tally={pick} odd={pick.odd} source="manual" store={store} />
            <button type="button" onClick={() => onOpen(game.id)} className="flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer">
              Ver partido <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
        {others.length > 0 && (
          <div className="border-t lg:border-t-0 lg:border-l border-slate-750">
            <button type="button" aria-expanded={showsOthers} onClick={() => setShowsOthers(!showsOthers)} className="lg:hidden w-full py-3 text-sm font-semibold text-slate-200 cursor-pointer">
              {showsOthers ? 'Ocultar otras opciones' : `Ver otras opciones (${Math.min(others.length, OTHERS_SHOWN)})`}
            </button>
            <ul className={`${showsOthers ? '' : 'hidden'} lg:block divide-y divide-slate-750`}>
              {others.slice(0, OTHERS_SHOWN).map(({ pick: p, game: g }) => (
                <li key={p.gameId}>
                  <button type="button" onClick={() => onOpen(g.id)} className="w-full text-left px-4 sm:px-5 py-3 cursor-pointer hover:bg-[#18253c] transition-colors">
                    <span className="block text-xs text-slate-400 truncate">{gameText(g)}</span>
                    <span className="block mt-1 text-sm font-bold text-white">{p.label}</span>
                    <CandidateFacts candidate={p} />
                    <Estimate pick={p} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="px-4 sm:px-6 py-3 border-t border-slate-750 text-[11px] text-slate-400">
        El estimado mezcla sus últimos 10 partidos con lo que dice la cuota. EV es la ganancia media esperada si ese estimado fuera
        exacto: no es seguro. {data!.reviewed < data!.upcoming && `Se revisaron ${data!.reviewed} de ${data!.upcoming} partidos por jugar.`}
      </p>
    </section>
  );
};
