import React from 'react';
import { Bookmark, Flame, Trophy, Search, Volleyball } from 'lucide-react';

interface MobileNavProps {
  activeModule: string;
  setActiveModule: (module: string) => void;
  liveCount: number;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeModule,
  setActiveModule,
  liveCount,
}) => {
  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#121826]/95 backdrop-blur-xl border-t border-slate-800 px-2 py-2 text-slate-300">
      <div className="grid grid-cols-5 gap-1 items-center max-w-md mx-auto text-xs">
        {/* Fútbol */}
        <button
          onClick={() => setActiveModule('partidos')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
            activeModule === 'partidos'
              ? 'text-white font-extrabold bg-[#1b2538] border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <div className="relative">
            <Trophy className="w-4 h-4 mb-1" />
            {liveCount > 0 && (
              <span className="absolute -top-1 -right-1.5 h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </div>
          <span className="text-[11px] font-bold">Fútbol</span>
        </button>

        {/* NBA */}
        <button
          onClick={() => setActiveModule('nba')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
            activeModule === 'nba'
              ? 'text-white font-extrabold bg-[#1b2538] border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Volleyball className="w-4 h-4 mb-1 text-slate-300" />
          <span className="text-[11px] font-bold">NBA</span>
        </button>

        {/* Mejores del día */}
        <button
          onClick={() => setActiveModule('mejores')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
            activeModule === 'mejores'
              ? 'text-white font-extrabold bg-[#1b2538] border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Flame className="w-4 h-4 mb-1 text-slate-300" />
          <span className="text-[11px] font-bold">Mejores</span>
        </button>

        {/* Buscador */}
        <button
          onClick={() => setActiveModule('buscador')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
            activeModule === 'buscador'
              ? 'text-white font-extrabold bg-[#1b2538] border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Search className="w-4 h-4 mb-1" />
          <span className="text-[11px] font-bold">Buscar</span>
        </button>

        {/* Mis picks */}
        <button
          onClick={() => setActiveModule('picks')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
            activeModule === 'picks'
              ? 'text-white font-extrabold bg-[#1b2538] border border-slate-700'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Bookmark className="w-4 h-4 mb-1 text-slate-300" />
          <span className="text-[11px] font-bold">Picks</span>
        </button>

      </div>
    </div>
  );
};
