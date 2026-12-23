import React from 'react';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { Match } from '../types/football';

interface DisciplineModuleProps {
  onSelectMatch: (matchId: string) => void;
  matches?: Match[];
}

const cardsLabel = (cards?: [number, number]) => (cards ? `${cards[0]} - ${cards[1]}` : 'N/D');

export const DisciplineModule: React.FC<DisciplineModuleProps> = ({ onSelectMatch, matches = [] }) => {
  const reported = matches.filter((m) => m.refereeName || m.detailedStats?.yellowCards || m.detailedStats?.redCards);

  return (
    <div className="space-y-6 w-full max-w-full overflow-hidden">
      <div className="p-5 sm:p-6 rounded-3xl bg-[#101c2e] border border-amber-500/30 space-y-2">
        <h2 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          Disciplina Arbitral
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
          Árbitros designados y tarjetas reportadas por ESPN en los partidos del día seleccionado.
        </p>
      </div>

      <div className="space-y-2">
        {reported.length === 0 && (
          <p className="p-5 rounded-2xl bg-[#131e30] border border-slate-750 text-sm text-slate-400">
            Aún no hay árbitros ni tarjetas publicados para esta fecha.
          </p>
        )}
        {reported.map((match) => (
          <button
            key={match.id}
            type="button"
            onClick={() => onSelectMatch(match.id)}
            className="w-full text-left p-4 rounded-2xl bg-[#131e30] hover:bg-[#18253a] border border-slate-750 flex items-center justify-between gap-4 cursor-pointer transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-white text-sm">
                {match.homeTeam.name} vs {match.awayTeam.name}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {match.league} • Árbitro: {match.refereeName || 'no disponible'}
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-slate-200 shrink-0">
              <span title="Tarjetas amarillas">🟨 {cardsLabel(match.detailedStats?.yellowCards)}</span>
              <span title="Tarjetas rojas">🟥 {cardsLabel(match.detailedStats?.redCards)}</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
