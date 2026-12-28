import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Flame } from 'lucide-react';
import { DayPick, DayPicks, Match } from '../types/football';
import { fetchDayTrends } from '../services/api';
import { getLeagueMeta } from '../utils/leagueUtils';
import { getDynamicDaysCarousel, getTodayTabInfo, formatColombia12h } from '../utils/dateUtils';
import { pairColors } from '../utils/teamColors';
import { PicksStore } from '../utils/usePicks';
import { CandidateFacts } from './AiPicks';
import { CountryFlag } from './CountryFlag';
import { Estimate, Order, ORDERS, OrderSwitch } from './FeaturedParts';
import { SavePick } from './SavePick';
import { ColorBand, MiniBars, TeamCrest } from './Visuals';

interface DayRadarBannerProps {
  selectedDate?: string;
  onOpenMatch: (match: Match) => void;
  matches?: Match[];
  store: PicksStore;
}

const OTHERS_SHOWN = 3;
type Pick = { match: Match; best: DayPick };

const MatchLine: React.FC<{ match: Match }> = ({ match: m }) => {
  const league = getLeagueMeta(m.league, m.leagueCode);
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-400 min-w-0">
      <CountryFlag country={league.country} leagueCode={m.leagueCode} icon={league.icon} className="w-4 h-2.5 shrink-0" />
      <span className="truncate">{league.shortName} • {formatColombia12h(m.kickoffTime)}</span>
    </span>
  );
};

/** The best market of the day in full, and the next ones in a line each. All above the minimum estimated chance. */
export const DayRadarBanner: React.FC<DayRadarBannerProps> = ({ selectedDate, onOpenMatch, matches = [], store }) => {
  const day = getDynamicDaysCarousel().find((d) => d.label === selectedDate) || getTodayTabInfo();
  const [trends, setTrends] = useState<DayPicks | null>(null);
  const [order, setOrder] = useState<Order>('value');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showsOthers, setShowsOthers] = useState<boolean>(false); // on phones the match list stays close
  const hasUpcoming = matches.some((m) => m.dateKey === day.dateKey && m.status === 'SCHEDULED');

  useEffect(() => {
    if (!hasUpcoming) return;
    let cancelled = false;
    setTrends(null);
    setState('loading');
    fetchDayTrends(day.dateKey)
      .then((t) => {
        if (cancelled) return;
        setTrends(t);
        setState('ready');
      })
      .catch(() => !cancelled && setState('error'));
    return () => {
      cancelled = true;
    };
  }, [day.dateKey, hasUpcoming]);

  const picks = useMemo<Pick[]>(
    () =>
      (trends?.[order] || []).flatMap((best) => {
        const match = matches.find((m) => m.id === best.matchId && m.dateKey === day.dateKey && m.status === 'SCHEDULED');
        return match ? [{ match, best }] : [];
      }),
    [matches, day.dateKey, trends, order]
  );

  if (!hasUpcoming) return null;
  if (picks.length === 0) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-[#141f33] px-4 py-3.5 text-sm text-slate-300">
        <Flame className={`w-4 h-4 text-sky-400 shrink-0 ${state === 'loading' ? 'animate-pulse' : ''}`} />
        {state === 'loading'
          ? 'Buscando las mejores opciones del día. Puede tardar un minuto...'
          : state === 'error'
            ? 'No se pudieron calcular las tendencias del día.'
            : 'Ningún mercado revisado de este día supera el 60% estimado con valor a favor.'}
      </p>
    );
  }

  const [{ match, best }, ...others] = picks;
  const colors = pairColors(match.homeTeam, match.awayTeam);
  const s = best.selection;
  const [line, side] =
    s.kind === 'btts' ? [0.5, s.side === 'yes' ? 'over' as const : 'under' as const] : [s.line, s.kind === 'total' ? s.side : 'over' as const];

  return (
    <section aria-label="Tendencia destacada" className="rounded-2xl bg-[#141f33] overflow-hidden">
      <ColorBand colors={colors} />
      <div className={others.length > 0 ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px]' : ''}>
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-sky-200">
              <Flame className="w-4 h-4 text-sky-400" /> {ORDERS.find((o) => o.id === order)!.title}
            </h2>
            <OrderSwitch value={order} onChange={setOrder} />
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 md:items-center">
            <div className="min-w-0">
              <span className="flex items-center gap-3">
                <TeamCrest key={match.homeTeam.id} src={match.homeTeam.logo} color={colors[0]} fallback={match.homeTeam.shortName} className="w-14 h-14 sm:w-16 sm:h-16" />
                <TeamCrest key={match.awayTeam.id} src={match.awayTeam.logo} color={colors[1]} fallback={match.awayTeam.shortName} className="w-14 h-14 sm:w-16 sm:h-16" />
                <span className="min-w-0 text-sm text-slate-300 leading-snug">{match.homeTeam.name}<br />{match.awayTeam.name}<MatchLine match={match} /></span>
              </span>
              <span className="block mt-4 mb-1 text-xl sm:text-2xl font-extrabold text-white leading-tight">{best.label}</span>
              <CandidateFacts candidate={best} />
              <Estimate pick={best} />
            </div>
            <div className="flex gap-5 min-w-0">
              {best.parts.filter((p) => p.values?.length).map((p) => <MiniBars key={`${best.label}${p.label}`} label={p.label} values={p.values!} line={line} side={side} isYesNo={s.kind === 'btts' || (line === 0.5 && side === 'under')} />)}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <SavePick key={`${match.id}${best.label}`} match={match} selection={s} tally={best} odd={best.odd} source="manual" store={store} />
            <button type="button" onClick={() => onOpenMatch(match)} className="flex items-center gap-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer">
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
            {others.slice(0, OTHERS_SHOWN).map(({ match: m, best: b }) => (
              <li key={m.id}>
                <button type="button" onClick={() => onOpenMatch(m)} className="w-full text-left px-4 sm:px-5 py-3 cursor-pointer hover:bg-[#18253c] transition-colors">
                  <MatchLine match={m} />
                  <span className="block mt-0.5 text-xs text-slate-300 truncate">{m.homeTeam.name} vs {m.awayTeam.name}</span>
                  <span className="block mt-1 text-sm font-bold text-white">{b.label}</span>
                  <CandidateFacts candidate={b} />
                  <Estimate pick={b} />
                </button>
              </li>
            ))}
          </ul>
          </div>
        )}
      </div>
      <p className="px-4 sm:px-6 py-3 border-t border-slate-750 text-[11px] text-slate-400">
        Solo opciones con más de 60% estimado y valor a favor. El estimado mezcla los últimos 10 partidos con lo que dice la cuota; el EV
        es la ganancia media esperada si fuera exacto: no es seguro.{' '}
        {trends!.reviewed < trends!.upcoming && `Se revisaron ${trends!.reviewed} de ${trends!.upcoming} partidos por jugar, los de las ligas principales.`}
      </p>
    </section>
  );
};
