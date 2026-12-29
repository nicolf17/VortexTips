import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { NbaGame, NbaTeam } from '../types/nba';
import { fetchNbaGames } from '../services/api';
import { getDynamicDaysCarousel, getTodayTabInfo } from '../utils/dateUtils';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';
import { signed } from '../utils/nba';
import { LIVE_REFRESH_MS } from '../utils/useMatchSummary';
import { PicksStore } from '../utils/usePicks';
import { NbaFeatured } from './NbaFeatured';
import { NbaGamePage } from './NbaGamePage';
import { ColorBand, LiveScore } from './Visuals';
import { pairColors } from '../utils/teamColors';

const STATUS: Record<Exclude<NbaGame['status'], 'SCHEDULED'>, string> = { LIVE: 'En vivo', FINISHED: 'Finalizado', POSTPONED: 'Aplazado' };

const TeamRow: React.FC<{ team: NbaTeam; odd: number | null; isWinner: boolean }> = ({ team, odd, isWinner }) => (
  <div className="flex items-center gap-3">
    <img src={team.logo} alt="" className="w-9 h-9 object-contain shrink-0" />
    <span className="min-w-0 flex-1">
      <span className="block font-bold text-white text-sm truncate">{team.fullName}</span>
      <span className="block text-xs text-slate-400">{team.record || NOT_AVAILABLE}</span>
    </span>
    {team.score !== null ? (
      <span className={`text-xl font-bold tabular-nums ${isWinner ? 'text-white' : 'text-slate-400'}`}><LiveScore value={team.score} className="px-1" /></span>
    ) : (
      <span className="text-sm font-bold text-sky-200 tabular-nums">{odd ? formatOdd(odd) : '–'}</span>
    )}
  </div>
);

const GameCard: React.FC<{ game: NbaGame; onOpen: () => void }> = ({ game, onOpen }) => {
  const { home, away, odds } = game;
  const leads = (a: NbaTeam, b: NbaTeam) => (a.score ?? 0) >= (b.score ?? 0);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Abrir ${away.fullName} en casa de ${home.fullName}`}
      className="text-left bg-[#111D30] hover:bg-[#16253d] rounded-2xl overflow-hidden cursor-pointer transition-colors group"
    >
      <ColorBand colors={pairColors(away, home)} />
      <span className="block p-4 space-y-3">
      <span className="flex items-center justify-between text-xs">
        <span className={`font-bold ${game.status === 'LIVE' ? 'text-emerald-300' : 'text-slate-300'}`}>
          {game.status === 'SCHEDULED' ? game.kickoffTime : STATUS[game.status]}
          {game.status === 'LIVE' && ` • ${game.detail}`}
        </span>
        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-300" />
      </span>
      <TeamRow team={away} odd={odds.away} isWinner={leads(away, home)} />
      <TeamRow team={home} odd={odds.home} isWinner={leads(home, away)} />
      {game.status === 'SCHEDULED' && (
        <span className="flex flex-wrap gap-x-4 gap-y-1 pt-3 border-t border-slate-750 text-xs text-slate-300">
          <span>Total: <strong className="text-white">{odds.total ? odds.total.line : NOT_AVAILABLE.toLowerCase()}</strong></span>
          <span>Hándicap: <strong className="text-white">{odds.spread ? `${home.name} ${signed(odds.spread.line)}` : NOT_AVAILABLE.toLowerCase()}</strong></span>
        </span>
      )}
      </span>
    </button>
  );
};

export const NbaModule: React.FC<{ store: PicksStore }> = ({ store }) => {
  const days = getDynamicDaysCarousel();
  const [dateKey, setDateKey] = useState<string>(getTodayTabInfo().dateKey);
  const [games, setGames] = useState<NbaGame[] | null>(null);
  const [error, setError] = useState<string>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<number>(0);
  const gamesRef = useRef<NbaGame[] | null>(null);
  gamesRef.current = games;

  useEffect(() => {
    let cancelled = false;
    setGames(null);
    setError('');
    const load = (isQuiet: boolean) =>
      fetchNbaGames(dateKey)
        .then((g) => {
          if (cancelled) return;
          setGames(g);
          setError('');
        })
        .catch((e) => !cancelled && !isQuiet && setError(e.message));
    load(false);
    // Only while something is being played
    const timer = setInterval(() => {
      const isInPlay = gamesRef.current?.some((g) => g.status === 'LIVE' || (g.status === 'SCHEDULED' && Date.parse(g.startsAt) <= Date.now()));
      if (document.visibilityState === 'visible' && isInPlay) load(true);
    }, LIVE_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [dateKey, attempt]);

  const opened = games?.find((g) => g.id === openId);
  const provider = games?.find((g) => g.odds.provider)?.odds.provider;

  return (
    <div className="space-y-4 w-full">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-white">NBA</h2>
        <p className="text-sm text-slate-300 mt-1">Abre un partido para ver las gráficas de cada jugador, los promedios y el análisis con IA.</p>
      </div>

      <div role="group" aria-label="Día" className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {days.map((d) => (
          <button
            key={d.dateKey}
            type="button"
            aria-pressed={d.dateKey === dateKey}
            onClick={() => setDateKey(d.dateKey)}
            className={`flex-1 min-w-[85px] py-2 px-2.5 rounded-xl text-center cursor-pointer ${
              d.dateKey === dateKey ? 'bg-[#17365f] text-white' : 'bg-[#111D30] hover:bg-slate-800 text-slate-300'
            }`}
          >
            <span className={`block text-xs font-bold ${d.isToday ? 'text-sky-300' : ''}`}>{d.dayName}</span>
            <span className="block text-sm font-bold mt-0.5">{d.label}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div role="alert" className="p-8 rounded-2xl bg-[#111D30] border border-amber-600/50 text-center space-y-3 text-sm text-slate-200">
          <p>{error}</p>
          <button type="button" onClick={() => setAttempt(attempt + 1)} className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer">
            Reintentar
          </button>
        </div>
      ) : !games ? (
        <p role="status" className="p-12 rounded-2xl bg-[#111D30] border border-slate-750 text-sm text-slate-300 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-400" /> Cargando partidos de la NBA...
        </p>
      ) : games.length === 0 ? (
        <p className="p-8 rounded-2xl bg-[#111D30] border border-slate-750 text-center text-sm text-slate-300">No hay partidos de la NBA este día.</p>
      ) : (
        <>
          <NbaFeatured key={dateKey} date={dateKey} games={games} onOpen={setOpenId} store={store} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {games.map((g) => <GameCard key={g.id} game={g} onOpen={() => setOpenId(g.id)} />)}
          </div>
          <p className="text-[11px] text-slate-400">
            Hora de Colombia. {provider ? `Cuotas de ${provider} (vía ESPN): compáralas con las de tu casa.` : `Cuotas: ${NOT_AVAILABLE.toLowerCase()}.`}
          </p>
        </>
      )}

      {opened && <NbaGamePage key={opened.id} game={opened} date={dateKey} onClose={() => setOpenId(null)} store={store} />}
    </div>
  );
};
