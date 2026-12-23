import React, { useState, useMemo } from 'react';
import { Search, X, Calendar, ChevronRight } from 'lucide-react';
import { Match } from '../types/football';
import { getLeagueMeta } from '../utils/leagueUtils';
import { formatColombia12h } from '../utils/dateUtils';
import { translateTeamName } from '../utils/localization';

interface SearchModuleProps {
  isOpen?: boolean;
  onClose?: () => void;
  onSelectMatch?: (match: Match) => void;
  matches?: Match[];
}

export const SearchModule: React.FC<SearchModuleProps> = ({
  isOpen = true,
  onClose,
  onSelectMatch,
  matches = [],
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMatches = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return matches.slice(0, 6);
    return matches.filter((m) =>
      [m.homeTeam.name, m.awayTeam.name, m.league, m.refereeName].some((text) => text?.toLowerCase().includes(q))
    );
  }, [searchQuery, matches]);

  if (!isOpen) return null;

  return (
    <div className="w-full max-w-4xl mx-auto py-2">
      <div className="bg-[#172133] rounded-2xl border border-slate-750 shadow-xl overflow-hidden text-slate-100">
        {/* Search Input Bar */}
        <div className="p-4 border-b border-slate-750 flex items-center gap-3 bg-[#131b2a]">
          <Search className="w-5 h-5 text-sky-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar partidos del día por club, liga o árbitro..."
            className="w-full bg-transparent text-white placeholder-slate-400 text-sm focus:outline-none font-medium"
            autoFocus
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              className="px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 border border-slate-700 rounded-lg cursor-pointer"
            >
              Esc
            </button>
          )}
        </div>

        {/* Results Container */}
        <div className="p-4 overflow-y-auto max-h-[65vh] space-y-6">
          {/* Matches Section */}
          {filteredMatches.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                Partidos Oficiales
              </h4>
              <div className="space-y-2">
                {filteredMatches.map((match) => {
                  const leagueMeta = getLeagueMeta(match.league, match.leagueCode);
                  return (
                    <div
                      key={match.id}
                      onClick={() => onSelectMatch && onSelectMatch(match)}
                      className="p-3 bg-[#131b2a] hover:bg-[#182337] rounded-xl border border-slate-750 hover:border-sky-500/50 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1">
                          <span>{leagueMeta.icon}</span>
                          <span className="font-semibold text-slate-300">{leagueMeta.shortName}</span>
                          <span>•</span>
                          <span className="font-mono text-sky-300 font-semibold">🇨🇴 {formatColombia12h(match.kickoffTime)}</span>
                        </div>
                        <div className="font-bold text-white text-sm group-hover:text-sky-300 transition-colors">
                          {translateTeamName(match.homeTeam.name)} vs {translateTeamName(match.awayTeam.name)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {match.odds && (
                          <div className="text-right text-xs font-mono text-slate-400">
                            <div>1: <strong className="text-white">{match.odds.home.toFixed(2)}</strong></div>
                            <div>2: <strong className="text-white">{match.odds.away.toFixed(2)}</strong></div>
                          </div>
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition-colors" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {filteredMatches.length === 0 && (
            <div className="py-12 text-center text-slate-400 text-sm">
              {searchQuery
                ? `No se encontraron resultados para "${searchQuery}". Intenta con otro término.`
                : 'No hay partidos disponibles para esta fecha.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
