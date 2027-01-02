import React, { useMemo, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { DayPick, Match, SavedPick } from '../types/football';
import { NbaDayPick, NbaGame } from '../types/nba';
import { useDayGames, useDayMatches, useDayTrends, useNbaDayPicks } from '../utils/useDay';
import { formatColombia12h, getDynamicDaysCarousel, getTodayTabInfo, hasKickedOff } from '../utils/dateUtils';
import { getLeagueMeta } from '../utils/leagueUtils';
import { pairColors } from '../utils/teamColors';
import { nbaPickMatch, PickMatch, PicksStore } from '../utils/usePicks';
import { CandidateFacts } from './AiPicks';
import { chartOf, Estimate, noPlayerOdds, oddsTime, Order, OrderSwitch, RULE } from './FeaturedParts';
import { NbaGamePage } from './NbaGamePage';
import { PickHistory } from './PickHistory';
import { PickCase } from './PickCase';
import { SavePick } from './SavePick';
import { ColorBand, MiniBars, PlayerPhoto, TeamCrest } from './Visuals';

type Sport = 'football' | 'nba';
const SPORTS: { id: Sport | 'all'; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'football', label: 'Fútbol' },
  { id: 'nba', label: 'NBA' },
];
const NAMES: Record<Sport, string> = { football: 'fútbol', nba: 'NBA' };

interface Item {
  id: string;
  sport: Sport;
  where: string;
  teams: string;
  match: PickMatch;
  selection: SavedPick['selection'];
  pick: Pick<DayPick, 'label' | 'hits' | 'games' | 'odd' | 'estimate' | 'ev' | 'argument' | 'betano'> & { parts: { label: string; values?: number[] }[]; risk?: string };
  sides: { name: string; logo: string; color: string }[];
  onOpen: () => void;
}

interface SportData<P, G> {
  picks: Record<Order, P[]>;
  games: G[];
  reviewed: number;
  upcoming: number;
  isPartial?: boolean;
}
type Loaded<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };

interface Source<T> {
  data: T | null;
  error: string;
  reload: () => unknown;
}

/** One sport on its own, so a failure or a wait in one does not hide the other. */
function joinSport<P, G>(games: Source<G[]>, picks: Source<Record<Order, P[]> & { reviewed: number; upcoming: number; isPartial?: boolean }>): Loaded<SportData<P, G>> {
  if (games.data && picks.data) {
    const { value, likely, reviewed, upcoming, isPartial } = picks.data;
    return { state: 'ready', data: { games: games.data, picks: { value, likely }, reviewed, upcoming, isPartial } };
  }
  const message = games.error || picks.error;
  return message ? { state: 'error', message } : { state: 'loading' };
}

const PickCard: React.FC<{ item: Item; store: PicksStore }> = ({ item, store }) => {
  const { pick, selection, sides } = item;
  const chart = chartOf(selection);
  return (
    <li className="rounded-2xl bg-[#141f33] overflow-hidden flex flex-col">
      <ColorBand colors={[sides[0].color, sides[1].color]} />
      <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col">
        <div className="flex items-center gap-3">
          {selection.kind === 'nba' && selection.market === 'player' ? (
            <PlayerPhoto playerId={selection.playerId} name={selection.playerName} className="w-12 h-12" />
          ) : (
            sides.map((s) => <TeamCrest key={s.name} src={s.logo} color={s.color} fallback={s.name.slice(0, 3)} className="w-12 h-12" />)
          )}
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">{item.where}</p>
            <p className="text-sm text-slate-200 leading-snug">{item.teams}</p>
          </div>
        </div>
        <div>
          <h3 className="text-lg font-extrabold text-white leading-tight mb-1">{pick.label}</h3>
          <CandidateFacts candidate={pick} />
          <Estimate pick={pick} />
          <PickCase argument={pick.argument} risk={pick.risk} />
        </div>
        <div className="flex gap-5">
          {pick.parts.filter((p) => p.values?.length).map((p) => <MiniBars key={p.label} label={p.label} values={p.values!} {...chart} />)}
        </div>
        <div className="mt-auto pt-1 flex flex-wrap items-center justify-between gap-2">
          <SavePick match={item.match} selection={selection} tally={pick} odd={pick.betano?.odd ?? pick.odd} source="manual" store={store} />
          <button type="button" onClick={item.onOpen} aria-label={`Ver partido: ${pick.label}`} className="flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer">
            Ver partido <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </li>
  );
};

/** The best market of each football match and NBA game of a day, in a single list. */
export const BestOfDayModule: React.FC<{ store: PicksStore; onOpenMatch: (m: Match) => void }> = ({ store, onOpenMatch }) => {
  const days = getDynamicDaysCarousel().filter((d) => d.dateKey >= getTodayTabInfo().dateKey);
  const [dateKey, setDateKey] = useState<string>(getTodayTabInfo().dateKey);
  const [order, setOrder] = useState<Order>('value');
  const [sport, setSport] = useState<Sport | 'all'>('all');
  const [view, setView] = useState<'picks' | 'history'>('picks');
  const [openGame, setOpenGame] = useState<NbaGame | null>(null);
  const [matches, trends, games, nbaPicks] = [useDayMatches(dateKey), useDayTrends(dateKey), useDayGames(dateKey), useNbaDayPicks(dateKey)];
  const football = useMemo(() => joinSport<DayPick, Match>(matches, trends), [matches.data, matches.error, trends.data, trends.error]);
  const nba = useMemo(() => joinSport<NbaDayPick, NbaGame>(games, nbaPicks), [games.data, games.error, nbaPicks.data, nbaPicks.error]);
  const retry = (id: Sport) => (id === 'football' ? [matches, trends] : [games, nbaPicks]).forEach((s) => s.reload());

  const items = useMemo<Item[]>(() => {
    const found: Item[] = [];
    if (football.state === 'ready') {
      for (const pick of football.data.picks[order]) {
        const m = football.data.games.find((x) => x.id === pick.matchId);
        // A match that has already started is no longer a pick
        if (!m || m.status !== 'SCHEDULED' || hasKickedOff(m.dateKey || '', m.kickoffTime)) continue;
        const colors = pairColors(m.homeTeam, m.awayTeam);
        found.push({
          id: `football_${m.id}_${pick.label}`, sport: 'football', match: m, selection: pick.selection, pick,
          where: `${getLeagueMeta(m.league, m.leagueCode).shortName} • ${formatColombia12h(m.kickoffTime)}`,
          teams: `${m.homeTeam.name} vs ${m.awayTeam.name}`,
          sides: [{ ...m.homeTeam, color: colors[0] }, { ...m.awayTeam, color: colors[1] }],
          onOpen: () => onOpenMatch(m),
        });
      }
    }
    if (nba.state === 'ready') {
      for (const pick of nba.data.picks[order]) {
        const g = nba.data.games.find((x) => x.id === pick.gameId);
        if (!g || g.status !== 'SCHEDULED' || Date.parse(g.startsAt) <= Date.now()) continue;
        const colors = pairColors(g.home, g.away);
        found.push({
          id: `nba_${pick.id}_${pick.gameId}`, sport: 'nba', match: nbaPickMatch(g), selection: pick.selection, pick,
          where: `NBA • ${g.kickoffTime}`,
          teams: `${g.away.name} en casa de ${g.home.name}`,
          sides: [{ name: g.home.name, logo: g.home.logo, color: colors[0] }, { name: g.away.name, logo: g.away.logo, color: colors[1] }],
          onOpen: () => setOpenGame(g),
        });
      }
    }
    return found.sort((a, b) => (order === 'value' ? b.pick.ev - a.pick.ev : b.pick.estimate - a.pick.estimate));
  }, [football, nba, order]);

  const shown = items.filter((i) => sport === 'all' || i.sport === sport);
  const sources = ([['football', football], ['nba', nba]] as const).filter(([id]) => sport === 'all' || sport === id);
  const loading = sources.filter(([, r]) => r.state === 'loading').map(([id]) => NAMES[id]);
  const failed = sources.flatMap(([id, r]) => (r.state === 'error' ? [{ id, message: r.message }] : []));
  const partial = sources.flatMap(([id, r]) => (r.state === 'ready' && r.data.isPartial ? [`${NAMES[id]} (${r.data.reviewed} de ${r.data.upcoming})`] : []));
  const missingOdds = nba.state === 'ready' && sport !== 'football' ? noPlayerOdds(nbaPicks.data?.withoutPlayerOdds) : '';
  const reviews = sources.flatMap(([id, r]) => (r.state === 'ready' && r.data.upcoming > 0 ? [`${r.data.reviewed} de ${r.data.upcoming} de ${NAMES[id]}`] : []));

  return (
    <div className="space-y-4 w-full">
      <div>
        <h2 className="text-lg sm:text-xl font-bold text-white">Mejores del día</h2>
        <p className="text-sm text-slate-300 mt-1">
          {view === 'picks' ? `La mejor opción de cada partido de fútbol y NBA, con ${RULE[order]}.` : 'Cómo les ha ido a los picks que ha dado la app.'}
        </p>
      </div>

      <div role="group" aria-label="Vista" className="flex gap-1 p-1 rounded-xl bg-[#0f1725] sm:max-w-xs">
        {([['picks', 'Del día'], ['history', 'Historial']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            onClick={() => setView(id)}
            className={`flex-1 px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${view === id ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'picks' && <div role="group" aria-label="Día" className="flex items-center gap-2 overflow-x-auto no-scrollbar">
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
      </div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Deporte" className="flex gap-1 p-1 rounded-lg bg-[#0f1725]">
          {SPORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={sport === s.id}
              onClick={() => setSport(s.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${sport === s.id ? 'bg-[#17365f] text-white' : 'text-slate-400 hover:text-white'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <OrderSwitch value={order} onChange={setOrder} />
      </div>

      {view === 'history' ? <PickHistory order={order} sport={sport} /> : <>

      {loading.length > 0 && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-[#141f33] px-4 py-3 text-sm text-slate-300">
          <RefreshCw className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
          Revisando {loading.join(' y ')}. Los picks van apareciendo a medida que están listos.
        </p>
      )}
      {failed.map((f) => (
        <div key={f.id} role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#141f33] px-4 py-3 text-sm text-amber-200">
          <span>No se pudo revisar {NAMES[f.id]}: {f.message}</span>
          <button type="button" onClick={() => retry(f.id)} className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer">Reintentar</button>
        </div>
      ))}
      {partial.length > 0 && (
        <p role="status" className="flex items-center gap-2 text-xs text-slate-300">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" /> Siguen llegando picks de {partial.join(' y ')}.
        </p>
      )}
      {missingOdds && <p className="text-xs text-slate-300">{missingOdds}</p>}
      {shown.length === 0 && loading.length === 0 && partial.length === 0 && failed.length === 0 && (
        <p className="p-8 rounded-2xl bg-[#111D30] text-center text-sm text-slate-300">
          {reviews.length === 0
            ? 'No hay partidos por jugar este día.'
            : `Ninguna opción de este día tiene ${RULE[order]}.`}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {shown.map((i) => <PickCard key={i.id} item={i} store={store} />)}
        </ul>
      )}
      <p className="text-xs text-slate-400">
        {reviews.length > 0 && `Partidos revisados: ${reviews.join(' y ')}. `}
        {oddsTime(Math.min(...[trends, nbaPicks].flatMap((s) => s.data?.updatedAt || [])) || null)}
        El estimado parte de lo que dice la cuota y se ajusta un poco con los últimos 10 partidos. El EV es la ganancia media esperada si fuera
        exacto: si es negativo, la cuota paga algo menos de lo justo. La cuota
        mínima deja un 3% a favor sobre el estimado. No es seguro. Cuotas de DraftKings (vía ESPN). Las de Betano se consultan
        pocas veces al día y se guardan con tu pick: confírmalas antes de apostar.
      </p>
      </>}

      {openGame && <NbaGamePage key={openGame.id} game={openGame} date={dateKey} onClose={() => setOpenGame(null)} store={store} />}
    </div>
  );
};
