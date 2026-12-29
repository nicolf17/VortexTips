import React, { useState, useMemo } from 'react';
import { Star, ChevronDown, ChevronUp, Pin, BarChart2 } from 'lucide-react';
import { Match } from '../types/football';
import { getLeagueMeta } from '../utils/leagueUtils';
import { formatColombia12h } from '../utils/dateUtils';
import { CountryFlag } from './CountryFlag';
import { LiveScore } from './Visuals';
import { getLocalizedTeamName } from '../utils/localization';
import { formatOdd, mainCornerLine, NOT_AVAILABLE, oddsSource } from '../utils/format';

interface CompactLeagueMatchListProps {
  matches: Match[];
  onOpenAnalysis: (match: Match) => void;
  onOpenStandings: (league: { slug: string; name: string }) => void;
  favoriteMatchIds?: string[];
  onToggleFavorite?: (matchId: string) => void;
}

interface LeagueGroup {
  leagueCode: string;
  leagueName: string;
  country: string;
  icon: string;
  fullTitle: string;
  matches: Match[];
}

export const CompactLeagueMatchList: React.FC<CompactLeagueMatchListProps> = ({
  matches,
  onOpenAnalysis,
  onOpenStandings,
  favoriteMatchIds,
  onToggleFavorite,
}) => {
  // Local fallback state for favorite matches if not controlled from parent
  const [internalFavs, setInternalFavs] = useState<Set<string>>(new Set());

  // State for collapsed leagues
  const [collapsedLeagues, setCollapsedLeagues] = useState<Set<string>>(new Set());

  const toggleFavorite = (e: React.MouseEvent, matchId: string) => {
    e.stopPropagation();
    if (onToggleFavorite) {
      onToggleFavorite(matchId);
    } else {
      setInternalFavs((prev) => {
        const next = new Set(prev);
        if (next.has(matchId)) next.delete(matchId);
        else next.add(matchId);
        return next;
      });
    }
  };

  const toggleLeagueCollapse = (leagueCode: string) => {
    setCollapsedLeagues((prev) => {
      const next = new Set(prev);
      if (next.has(leagueCode)) next.delete(leagueCode);
      else next.add(leagueCode);
      return next;
    });
  };

  // Group matches strictly by league preserving authentic tournament order
  const leagueGroups: LeagueGroup[] = useMemo(() => {
    const priorityMap: Record<string, number> = {
      COL: 1,
      UCL: 2,
      ESP: 3,
      EPL: 4,
      ITA: 5,
      GER: 6,
      FRA: 7,
      LIB: 8,
      UEL: 9,
      LMX: 10,
    };

    const map = new Map<string, Match[]>();

    matches.forEach((m) => {
      const code = m.leagueCode || 'OTHER';
      if (!map.has(code)) {
        map.set(code, []);
      }
      map.get(code)!.push(m);
    });

    const groups: LeagueGroup[] = [];

    map.forEach((matchList, code) => {
      const sample = matchList[0];
      const meta = getLeagueMeta(sample.league, code);
      const countryCaps = meta.country ? meta.country.toUpperCase() : 'COMPETICIÓN';

      // Title matching Flashscore style: e.g. "COLOMBIA: Liga BetPlay" or "ESPAÑA: LaLiga EA Sports"
      const fullTitle = meta.isInternational
        ? `${countryCaps}: ${meta.name}`
        : `${countryCaps}: ${meta.name}`;

      // Sort matches in group: favorites first, then by kickoff time
      const sortedMatches = [...matchList].sort((a, b) => {
        const aFav = favoriteMatchIds ? favoriteMatchIds.includes(a.id) : internalFavs.has(a.id);
        const bFav = favoriteMatchIds ? favoriteMatchIds.includes(b.id) : internalFavs.has(b.id);
        if (aFav !== bFav) return bFav ? 1 : -1;
        return a.kickoffTime.localeCompare(b.kickoffTime);
      });

      groups.push({
        leagueCode: code,
        leagueName: meta.name,
        country: meta.country,
        icon: meta.icon,
        fullTitle,
        matches: sortedMatches,
      });
    });

    // Sort groups according to tournament priority
    return groups.sort((a, b) => {
      const prioA = priorityMap[a.leagueCode] || 99;
      const prioB = priorityMap[b.leagueCode] || 99;
      return prioA - prioB;
    });
  }, [matches, favoriteMatchIds, internalFavs]);

  if (matches.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4 w-full">
      {leagueGroups.map((group) => {
        const isCollapsed = collapsedLeagues.has(group.leagueCode);

        return (
          <div
            key={group.leagueCode}
            className="rounded-xl overflow-hidden bg-[#121929]"
          >
            {/* Flashscore-style League Header Bar with prominent Country Flag */}
            <div
              onClick={() => toggleLeagueCollapse(group.leagueCode)}
              className="bg-[#152033] hover:bg-[#18253b] px-3.5 py-2.5 flex items-center justify-between cursor-pointer select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 truncate">
                {/* Pin Icon */}
                <Pin className="w-3.5 h-3.5 text-slate-400 rotate-45 shrink-0 hidden sm:inline" />

                {/* Country Flag & Tournament Title */}
                <div className="flex items-center gap-2 truncate">
                  <CountryFlag
                    country={group.country}
                    leagueCode={group.leagueCode}
                    icon={group.icon}
                    className="w-5 h-3.5 shadow-sm shrink-0"
                  />
                  <span className="font-extrabold text-white text-xs sm:text-sm tracking-tight truncate">
                    {group.fullTitle}
                  </span>
                </div>
              </div>

              {/* Right side: Clasificación link & Collapse Chevron */}
              <div className="flex items-center gap-3 shrink-0 text-xs">
                {group.matches[0].leagueSlug && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenStandings({ slug: group.matches[0].leagueSlug!, name: group.leagueName });
                    }}
                    className="text-slate-300 hover:text-white font-semibold underline underline-offset-2 text-xs transition-colors cursor-pointer"
                  >
                    Clasificación
                  </button>
                )}
                <div className="text-slate-400 hover:text-white transition-colors">
                  {isCollapsed ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronUp className="w-4 h-4" />
                  )}
                </div>
              </div>
            </div>

            {/* Match Rows List */}
            {!isCollapsed && (
              <div className="divide-y divide-slate-800/80">
                {group.matches.map((match) => {
                  const isFav = favoriteMatchIds ? favoriteMatchIds.includes(match.id) : internalFavs.has(match.id);
                  const isLive = match.status === 'LIVE';
                  const isFinished = match.status === 'FINISHED';

                  // 12-hour Colombia kickoff time (e.g. "2:00 PM", "7:30 PM")
                  const time12h = formatColombia12h(match.kickoffTime);

                  const goalLine = match.odds.totalLine;
                  const corners = mainCornerLine(match.odds.corners);

                  return (
                    <div
                      key={match.id}
                      onClick={() => onOpenAnalysis(match)}
                      className="px-3 sm:px-4 py-2.5 hover:bg-[#182338] transition-colors cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-3 group"
                    >
                      {/* Left Side: Favorite Star + 12h Time + Teams (Stacked) + Center Status */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Interactive Favorite Star */}
                        <button
                          type="button"
                          onClick={(e) => toggleFavorite(e, match.id)}
                          className="text-slate-400 hover:text-amber-400 transition-colors p-0.5 shrink-0 cursor-pointer"
                          title={isFav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              isFav
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-400 group-hover:text-slate-200'
                            }`}
                          />
                        </button>

                        {/* Kickoff Time (12h Colombia AM/PM) or Live Status */}
                        <div className="w-16 sm:w-20 shrink-0 text-left">
                          {isLive ? (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-950/70 border border-emerald-800/50 px-1.5 py-0.5 rounded animate-pulse">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              <span>{match.minute ? `${match.minute}'` : 'VIVO'}</span>
                            </span>
                          ) : isFinished ? (
                            <span className="text-[11px] font-bold text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                              Final
                            </span>
                          ) : (
                            <span className="text-xs font-mono font-bold text-slate-300">
                              {time12h}
                            </span>
                          )}
                        </div>

                        {/* Teams Stack (Home & Away with Club Logos) */}
                        <div className="flex-1 min-w-0 pr-2 space-y-1">
                          {/* Home Team */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 truncate">
                              <div className="w-6 h-6 rounded-full bg-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                                {match.homeTeam.logo ? (
                                  <img
                                    src={match.homeTeam.logo}
                                    alt={match.homeTeam.name}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <span className="text-[10px] font-bold text-slate-800">
                                    {match.homeTeam.shortName?.substring(0, 2) || 'L'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-sm font-semibold truncate ${
                                  isFinished && (match.homeScore ?? 0) > (match.awayScore ?? 0)
                                    ? 'text-white font-bold'
                                    : 'text-slate-200'
                                } group-hover:text-sky-300 transition-colors`}
                              >
                                {getLocalizedTeamName(match.homeTeam.name)}
                              </span>
                            </div>
                            {(isLive || isFinished) && (
                              <LiveScore value={match.homeScore} className="px-1 text-sm font-extrabold text-white tabular-nums shrink-0" />
                            )}
                          </div>

                          {/* Away Team */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 truncate">
                              <div className="w-6 h-6 rounded-full bg-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                                {match.awayTeam.logo ? (
                                  <img
                                    src={match.awayTeam.logo}
                                    alt={match.awayTeam.name}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      (e.target as HTMLElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <span className="text-[10px] font-bold text-slate-800">
                                    {match.awayTeam.shortName?.substring(0, 2) || 'V'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-sm font-semibold truncate ${
                                  isFinished && (match.awayScore ?? 0) > (match.homeScore ?? 0)
                                    ? 'text-white font-bold'
                                    : 'text-slate-200'
                                } group-hover:text-sky-300 transition-colors`}
                              >
                                {getLocalizedTeamName(match.awayTeam.name)}
                              </span>
                            </div>
                            {(isLive || isFinished) && (
                              <LiveScore value={match.awayScore} className="px-1 text-sm font-extrabold text-white tabular-nums shrink-0" />
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Side: Exact requested Odds Columns with light blue highlighting */}
                      <div className="flex flex-wrap items-center md:justify-end gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-800/80">
                        {match.odds.hasRealOdds ? (
                          <>
                            <div
                              className="px-2 py-1 flex items-center gap-1.5 text-xs tabular-nums text-slate-300"
                              title={`Local, empate, visitante. ${oddsSource(match.odds)}`}
                            >
                              <span className="text-slate-400 font-semibold">1X2</span>
                              <span className="font-bold text-white">{formatOdd(match.odds.home)}</span>
                                              <span>{formatOdd(match.odds.draw)}</span>
                                              <span className="font-bold text-white">{formatOdd(match.odds.away)}</span>
                            </div>
                            {goalLine && match.odds.totalOver && (
                              <div
                                className="px-2 py-1 flex items-center gap-1 text-xs tabular-nums"
                                title={`Más de ${goalLine} goles`}
                              >
                                <span className="text-slate-400 font-semibold">+{goalLine}</span>
                                <span className="font-bold text-white">{formatOdd(match.odds.totalOver)}</span>
                              </div>
                            )}
                            {match.odds.bttsYes && (
                              <div
                                className="px-2 py-1 flex items-center gap-1 text-xs tabular-nums"
                                title="Ambos equipos anotan: sí"
                              >
                                <span className="text-slate-400 font-semibold">AA</span>
                                <span className="font-bold text-white">{formatOdd(match.odds.bttsYes)}</span>
                              </div>
                            )}
                            {corners && (
                              <div
                                className="px-2 py-1 flex items-center gap-1 text-xs tabular-nums"
                                title={`Más de ${corners.line} córners`}
                              >
                                <span className="text-slate-400 font-semibold">+{corners.line} córners</span>
                                <span className="font-bold text-white">{formatOdd(corners.over)}</span>
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">Cuotas: {NOT_AVAILABLE.toLowerCase()}</span>
                        )}

                        {/* Quick Stats trigger button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenAnalysis(match);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-colors"
                          title="Abrir análisis estadístico completo"
                        >
                          <BarChart2 className="w-3.5 h-3.5 text-slate-300" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
