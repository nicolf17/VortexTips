import React from 'react';
import { Activity, Search, Calendar, Volleyball } from 'lucide-react';
import { getTodayTabInfo } from '../utils/dateUtils';
import { getLeagueMeta } from '../utils/leagueUtils';
import { CountryFlag } from './CountryFlag';

interface FooterProps {
  onResetToHome: () => void;
  onOpenSearch: () => void;
  onSelectLeague: (league: string) => void;
  onOpenNba: () => void;
  onOpenToday: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onResetToHome,
  onOpenSearch,
  onSelectLeague,
  onOpenNba,
  onOpenToday,
}) => {
  const todayInfo = getTodayTabInfo();

  const leaguesList = [
    { code: 'COL', name: 'Liga BetPlay Dimayor' },
    { code: 'UCL', name: 'UEFA Champions League' },
    { code: 'EPL', name: 'Premier League' },
    { code: 'ESP', name: 'LaLiga EA Sports' },
    { code: 'ITA', name: 'Serie A' },
    { code: 'GER', name: 'Bundesliga' },
  ];

  return (
    <footer className="bg-[#121826] border-t border-slate-800 mt-16 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand & Mission */}
          <div className="md:col-span-1 space-y-3">
            <button
              onClick={onResetToHome}
              className="flex items-center gap-2.5 text-left group focus:outline-none cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shadow-xs">
                <Activity className="w-4 h-4 text-slate-300" />
              </div>
              <span className="text-lg font-extrabold text-white">
                VORTEXTIPS
              </span>
            </button>
            <p className="text-slate-400 text-xs leading-relaxed">
              Partidos, cuotas y estadísticas de fútbol y NBA en hora de Colombia.
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 border border-slate-700 text-[11px] font-semibold">
                <CountryFlag country="Colombia" className="w-4 h-2.5" /> {todayInfo.label} • Hora Colombia
              </span>
            </div>
          </div>

          {/* Quick Navigation Links */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              Navegación Rápida
            </h4>
            <ul className="space-y-2">
              <li>
                <button
                  onClick={onResetToHome}
                  className="hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Cartelera Principal
                </button>
              </li>
              <li>
                <button
                  onClick={onOpenToday}
                  className="hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Partidos de Hoy ({todayInfo.label})
                </button>
              </li>
              <li>
                <button
                  onClick={onOpenSearch}
                  className="hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  Buscador de Partidos
                </button>
              </li>
              <li>
                <button
                  onClick={onOpenNba}
                  className="hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Volleyball className="w-3.5 h-3.5 text-slate-400" />
                  NBA
                </button>
              </li>
            </ul>
          </div>

          {/* Top Leagues Shortcuts with flags */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              Competiciones & Ligas
            </h4>
            <ul className="space-y-2">
              {leaguesList.map((lg) => {
                const meta = getLeagueMeta(lg.name, lg.code);
                return (
                  <li key={lg.code}>
                    <button
                      onClick={() => onSelectLeague(lg.code)}
                      className="hover:text-white transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <CountryFlag leagueCode={lg.code} icon={meta.icon} className="w-4 h-2.5" />
                      <span>{meta.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Data integrity notice */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-3">
              Integridad de Datos
            </h4>
            <p className="text-slate-400 text-xs leading-relaxed">
              Datos y cuotas publicados por ESPN, normalmente de DraftKings. Pueden diferir de los de tu casa de apuestas. Si un dato no está publicado, verás "No disponible".
            </p>
            <div className="mt-3 p-3 bg-[#172032] rounded-xl border border-slate-750 text-[11px] text-slate-400">
              <span className="text-emerald-400 font-bold block mb-1">Hora de Colombia</span>
              Los horarios se muestran en UTC-5.
            </div>
          </div>
        </div>

        <p className="mt-8 p-3 rounded-xl border border-amber-500/40 bg-[#172032] text-slate-300 text-xs leading-relaxed flex items-start gap-2.5">
          <strong className="text-amber-300 text-sm shrink-0">+18</strong>
          <span>
            Solo para mayores de edad. Las estadísticas y los análisis no garantizan resultados. Apuesta con
            responsabilidad y solo dinero que puedas permitirte perder.
          </span>
        </p>

        {/* Bottom copyright */}
        <div className="mt-8 pt-6 border-t border-slate-800 text-center text-slate-400 text-[11px]">
          © {new Date().getFullYear()} VortexTips. Todos los derechos reservados. Plataforma de analítica deportiva.
        </div>
        <div className="mt-8 pt-6 border-t border-slate-800 text-center text-slate-400 text-[11px]">
          By Nicolas Lopez Forero
        </div>
      </div>
    </footer>
  );
};
