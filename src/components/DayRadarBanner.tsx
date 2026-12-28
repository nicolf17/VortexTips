import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Flame } from 'lucide-react';
import { Match, TrendCandidate } from '../types/football';
import { fetchDayTrends } from '../services/api';
import { getLeagueMeta } from '../utils/leagueUtils';
import { getDynamicDaysCarousel, getTodayTabInfo, formatColombia12h } from '../utils/dateUtils';
import { pairColors } from '../utils/teamColors';
import { CandidateFacts } from './AiPicks';
import { CountryFlag } from './CountryFlag';
import { ColorBand, MiniBars, TeamCrest } from './Visuals';

interface DayRadarBannerProps {
  selectedDate?: string;
  onOpenMatch: (match: Match) => void;
  matches?: Match[];
}

const OTHERS_SHOWN = 3;
type Pick = { match: Match; best: TrendCandidate };

const MatchLine: React.FC<{ match: Match }> = ({ match: m }) => {
  const league = getLeagueMeta(m.league, m.leagueCode);
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-400 min-w-0">
      <CountryFlag country={league.country} leagueCode={m.leagueCode} icon={league.icon} className="w-4 h-2.5 shrink-0" />
      <span className="truncate">{league.shortName} • {formatColombia12h(m.kickoffTime)}</span>
    </span>
  );
};

/** The strongest trend of the day in full, and the next ones in a line each. */
export const DayRadarBanner: React.FC<DayRadarBannerProps> = ({ selectedDate, onOpenMatch, matches = [] }) => {
  const day = getDynamicDaysCarousel().find((d) => d.label === selectedDate) || getTodayTabInfo();
  const [trends, setTrends] = useState<Record<string, TrendCandidate[]>>({});
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showsOthers, setShowsOthers] = useState<boolean>(false); // on phones the match list stays close
  const hasUpcoming = matches.some((m) => m.dateKey === day.dateKey && m.status === 'SCHEDULED');

  useEffect(() => {
    if (!hasUpcoming) return;
    let cancelled = false;
    setTrends({});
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
      matches
        .filter((m) => m.dateKey === day.dateKey && m.status === 'SCHEDULED' && trends[m.id]?.[0])
        .map((match) => ({ match, best: trends[match.id][0] }))
        .sort((a, b) => (b.best.score ?? -1) - (a.best.score ?? -1)),
    [matches, day.dateKey, trends]
  );

  if (!hasUpcoming) return null;
  if (picks.length === 0) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl bg-[#141f33] px-4 py-3.5 text-sm text-slate-300">
        <Flame className={`w-4 h-4 text-sky-400 shrink-0 ${state === 'loading' ? 'animate-pulse' : ''}`} />
        {state === 'loading'
          ? 'Buscando la tendencia más fuerte del día. Puede tardar un minuto...'
          : state === 'error'
            ? 'No se pudieron calcular las tendencias del día.'
            : 'Ningún partido revisado de este día tiene una tendencia clara.'}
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
        <button type="button" onClick={() => onOpenMatch(match)} className="w-full text-left p-4 sm:p-6 cursor-pointer hover:bg-[#18253c] transition-colors">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="flex items-center gap-1.5 text-sm font-bold text-sky-200">
              <Flame className="w-4 h-4 text-sky-400" /> La tendencia más fuerte del día
            </span>
            <MatchLine match={match} />
          </span>
          <span className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-8 md:items-center">
            <span className="block min-w-0">
              <span className="flex items-center gap-3">
                <TeamCrest src={match.homeTeam.logo} color={colors[0]} fallback={match.homeTeam.shortName} className="w-14 h-14 sm:w-16 sm:h-16" />
                <TeamCrest src={match.awayTeam.logo} color={colors[1]} fallback={match.awayTeam.shortName} className="w-14 h-14 sm:w-16 sm:h-16" />
                <span className="min-w-0 text-sm text-slate-300 leading-snug">{match.homeTeam.name}<br />{match.awayTeam.name}</span>
              </span>
              <span className="block mt-4 mb-1 text-xl sm:text-2xl font-extrabold text-white leading-tight">{best.label}</span>
              <CandidateFacts candidate={best} />
            </span>
            <span className="flex gap-5 min-w-0">
              {best.parts.filter((p) => p.values?.length).map((p) => <MiniBars key={p.label} label={p.label} values={p.values!} line={line} side={side} isYesNo={s.kind === 'btts'} />)}
            </span>
          </span>
          <span className="mt-4 flex items-center justify-between gap-3 text-xs text-slate-400">
            <span>Azul: se cumplió. Es historial, no un pronóstico.</span>
            <span className="flex items-center gap-1 font-bold text-sky-300 shrink-0">Ver partido <ChevronRight className="w-4 h-4" /></span>
          </span>
        </button>
        {others.length > 0 && (
          <div className="border-t lg:border-t-0 lg:border-l border-slate-750">
          <button type="button" aria-expanded={showsOthers} onClick={() => setShowsOthers(!showsOthers)} className="lg:hidden w-full py-3 text-sm font-semibold text-slate-200 cursor-pointer">
            {showsOthers ? 'Ocultar otras tendencias' : `Ver otras tendencias (${Math.min(others.length, OTHERS_SHOWN)})`}
          </button>
          <ul className={`${showsOthers ? '' : 'hidden'} lg:block divide-y divide-slate-750`}>
            {others.slice(0, OTHERS_SHOWN).map(({ match: m, best: b }) => (
              <li key={m.id}>
                <button type="button" onClick={() => onOpenMatch(m)} className="w-full text-left px-4 sm:px-5 py-3 cursor-pointer hover:bg-[#18253c] transition-colors">
                  <MatchLine match={m} />
                  <span className="block mt-0.5 text-xs text-slate-300 truncate">{m.homeTeam.name} vs {m.awayTeam.name}</span>
                  <span className="block mt-1 text-sm font-bold text-white">{b.label}</span>
                  <CandidateFacts candidate={b} />
                </button>
              </li>
            ))}
          </ul>
          </div>
        )}
      </div>
    </section>
  );
};
