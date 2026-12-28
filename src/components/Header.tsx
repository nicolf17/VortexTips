import React from 'react';
import { Search, Flame, RefreshCw, Activity } from 'lucide-react';
import { CountryFlag } from './CountryFlag';
import { Avatar } from './AccountDialog';
import type { Account } from '../utils/useAccount';
import { getTodayTabInfo, getColombiaCurrentTimeStr } from '../utils/dateUtils';

interface HeaderProps {
  activeModule: string;
  onChangeModule: (module: string) => void;
  onResetToHome: () => void;
  onOpenSearch: () => void;
  onRefreshData?: () => void;
  isRefreshing?: boolean;
  /** null when sign in is not configured. */
  account?: { user: Account | null; onOpen: () => void } | null;
}

export const Header: React.FC<HeaderProps> = ({
  activeModule,
  onChangeModule,
  onResetToHome,
  onOpenSearch,
  onRefreshData,
  isRefreshing = false,
  account = null,
}) => {
  const todayInfo = getTodayTabInfo();
  const [cotTime, setCotTime] = React.useState<string>(getColombiaCurrentTimeStr());

  React.useEffect(() => {
    const timer = setInterval(() => {
      setCotTime(getColombiaCurrentTimeStr());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-[#080D18]/95 backdrop-blur-md border-b border-slate-800 text-slate-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand / Logo - Clicking returns to Home */}
        <button
          onClick={onResetToHome}
          className="flex items-center gap-3 group text-left transition-transform active:scale-98 focus:outline-none cursor-pointer"
          title="Volver al menú principal"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shadow-sm group-hover:border-slate-600 transition-colors">
            <Activity className="w-5 h-5 text-slate-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-extrabold tracking-tight text-white">
                VORTEXTIPS
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium hidden sm:block whitespace-nowrap">
              Partidos, cuotas y estadísticas
            </p>
          </div>
        </button>

        {/* Desktop menu; small screens use MobileNav */}
        <nav className="hidden lg:flex items-center gap-1 text-sm font-semibold" aria-label="Principal">
          {[
            { id: 'partidos', label: 'Fútbol' },
            { id: 'nba', label: 'NBA' },
            { id: 'mejores', label: 'Mejores del día' },
            { id: 'picks', label: 'Mis picks' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => onChangeModule(item.id)}
              aria-current={activeModule === item.id ? 'page' : undefined}
              className={`px-3 py-2 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                activeModule === item.id ? 'bg-[#0f2442] text-sky-100' : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Right side: Clean, dynamic Colombia time & quick search */}
        <div className="flex items-center gap-3">
          {/* Dynamic Colombia Date & Time Badge */}
          <div className="hidden xl:flex items-center gap-2 text-xs font-medium text-slate-300 bg-[#111D30] border border-slate-750 px-3 py-1.5 rounded-lg">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <CountryFlag country="Colombia" className="w-4 h-2.5" />
            <span className="whitespace-nowrap">{todayInfo.fullDate}</span>
            <span className="text-slate-600">|</span>
            <span className="font-mono text-white font-semibold whitespace-nowrap">{cotTime}</span>
          </div>

          {/* Refresh Action */}
          {onRefreshData && (
            <button
              onClick={onRefreshData}
              disabled={isRefreshing}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700 cursor-pointer"
              title="Sincronizar cuotas y estadísticas en vivo"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-slate-300' : ''}`} />
            </button>
          )}

          {/* Clean Search Trigger */}
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2.5 px-3.5 py-1.5 text-xs font-medium text-slate-300 bg-[#111D30] hover:bg-slate-800 hover:text-white border border-slate-750 hover:border-slate-600 rounded-lg transition-all shadow-xs cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden sm:inline">Buscar partido</span>
            <span className="sm:hidden">Buscar</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[11px] bg-slate-850 border border-slate-700 rounded text-slate-400 font-mono">
              {/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}
            </kbd>
          </button>

          {account && (
            <button
              type="button"
              onClick={account.onOpen}
              aria-label={account.user ? `Tu cuenta: ${account.user.name}` : 'Iniciar sesión'}
              className={account.user ? 'rounded-full cursor-pointer shrink-0' : 'px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer shrink-0'}
            >
              {account.user ? <Avatar name={account.user.name} picture={account.user.picture} /> : 'Entrar'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
