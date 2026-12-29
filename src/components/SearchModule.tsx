import React, { useEffect, useState, useMemo } from 'react';
import { Search, X, ChevronRight } from 'lucide-react';
import { Match } from '../types/football';
import { getLeagueMeta } from '../utils/leagueUtils';
import { formatColombia12h, getDynamicDaysCarousel } from '../utils/dateUtils';
import { fetchMatchesOfDays } from '../services/api';
import { CountryFlag } from './CountryFlag';
import { formatOdd } from '../utils/format';

interface SearchModuleProps {
  onSelectMatch?: (match: Match) => void;
}

const MAX_RESULTS = 60;

// "atletico" also finds "Atlético"
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const SearchModule: React.FC<SearchModuleProps> = ({ onSelectMatch }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [days] = useState(getDynamicDaysCarousel);
  const [found, setFound] = useState<{ matches: Match[]; failedLeagues: string[] } | null>(null);
  const [hasFailed, setHasFailed] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    fetchMatchesOfDays(days.map((d) => d.dateKey))
      .then((r) => !cancelled && setFound(r))
      .catch(() => !cancelled && setHasFailed(true));
    return () => {
      cancelled = true;
    };
  }, [days]);

  const isLoading = !found && !hasFailed;
  const failedLeagues = found?.failedLeagues || [];
  // Today and the coming days first, yesterday last
  const matches = useMemo(
    () => [...days.slice(1), days[0]].flatMap((d) => (found?.matches || []).filter((m) => m.dateKey === d.dateKey)),
    [days, found]
  );

  const results = useMemo(() => {
    const q = normalize(searchQuery.trim());
    if (!q) return matches;
    return matches.filter((m) =>
      [m.homeTeam.name, m.awayTeam.name, m.league, m.refereeInfo?.name || ''].some((s) => normalize(s).includes(q))
    );
  }, [searchQuery, matches]);

  return (
    <div className="w-full max-w-4xl mx-auto py-2">
      <div className="bg-[#172133] rounded-2xl border border-slate-700 shadow-xl overflow-hidden text-slate-100">
        <div className="p-4 border-b border-slate-700 flex items-center gap-3 bg-[#131b2a]">
          <Search className="w-5 h-5 text-sky-400 shrink-0" />
          <input
            id="match-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar club, liga o árbitro..."
            aria-label="Buscar club, liga o árbitro"
            className="w-full bg-transparent text-white placeholder-slate-400 text-sm focus:outline-none font-medium"
            autoFocus
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              aria-label="Borrar búsqueda"
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-2">
          <p className="text-xs text-slate-400 pb-1">
            {results.length} {results.length === 1 ? 'partido' : 'partidos'} del {days[0].label} al {days[days.length - 1].label}.
            {isLoading && ' Cargando, unos 10 segundos la primera vez...'}
          </p>
          {hasFailed && (
            <p role="alert" className="text-sm text-amber-200">No se pudieron cargar los partidos. Inténtalo en unos minutos.</p>
          )}
          {failedLeagues.length > 0 && (
            <p role="alert" className="text-xs text-amber-200">Faltan estas ligas, no se pudieron cargar: {failedLeagues.join(', ')}.</p>
          )}
          {results.slice(0, MAX_RESULTS).map((match) => {
            const day = days.find((d) => d.dateKey === match.dateKey);
            const leagueMeta = getLeagueMeta(match.league, match.leagueCode);
            return (
              <button
                key={match.id}
                onClick={() => onSelectMatch?.(match)}
                className="w-full text-left p-3 bg-[#131b2a] hover:bg-[#182337] rounded-xl border border-slate-700 hover:border-sky-500/50 transition-colors cursor-pointer flex items-center justify-between gap-3 group"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-xs text-slate-400 mb-1">
                    <CountryFlag leagueCode={match.leagueCode} icon={leagueMeta.icon} className="w-4 h-2.5" />
                    {leagueMeta.shortName} • {day ? `${day.dayName} ${day.label}` : match.dateFormatted} •{' '}
                    {formatColombia12h(match.kickoffTime)}
                  </span>
                  <span className="block font-bold text-white text-sm group-hover:text-sky-300">
                    {match.homeTeam.name} vs {match.awayTeam.name}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  {match.status !== 'SCHEDULED' ? (
                    <strong className="font-mono text-white">
                      {match.homeScore ?? '–'} - {match.awayScore ?? '–'}
                    </strong>
                  ) : (
                  <span className="text-right text-xs font-mono text-slate-400">
                    <span className="block">1: <strong className="text-white">{formatOdd(match.odds.home)}</strong></span>
                    <span className="block">2: <strong className="text-white">{formatOdd(match.odds.away)}</strong></span>
                  </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </span>
              </button>
            );
          })}
          {results.length > MAX_RESULTS && (
            <p className="text-xs text-slate-400 text-center pt-2">
              Se muestran los primeros {MAX_RESULTS}. Escribe un equipo o una liga para afinar.
            </p>
          )}
          {results.length === 0 && found && (
            <div className="py-10 text-center text-slate-300 text-sm">
              {searchQuery
                ? `No hay partidos de "${searchQuery}" en estos días.`
                : 'No hay partidos en estos días.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
