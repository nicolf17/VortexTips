import React, { useState } from 'react';
import {
  X,
  ShieldAlert,
  BarChart2,
  Users,
  History,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { DetailedMatchStats, Match, VerifiedHistoricalMatch, VerifiedMatchDossier } from '../types/football';
import { fetchMatchDossier } from '../services/api';
import { DossierPanel } from './DossierPanel';
import { getLeagueMeta } from '../utils/leagueUtils';
import { formatColombia12h } from '../utils/dateUtils';

type DetailTab = 'events' | 'stats' | 'lineups' | 'markets' | 'form' | 'referee' | 'h2h';

interface FlashscoreDetailModalProps {
  match: Match | null;
  isOpen: boolean;
  onClose: () => void;
  onToggleSelection?: (selection: any) => void;
  selectedSelections?: any[];
  initialTab?: DetailTab;
}

const STAT_ROWS: { key: keyof DetailedMatchStats; label: string; suffix?: string }[] = [
  { key: 'possession', label: 'Posesión de Balón', suffix: '%' },
  { key: 'xg', label: 'Goles Esperados (xG)' },
  { key: 'shotsTotal', label: 'Remates Totales' },
  { key: 'shotsOnTarget', label: 'Tiros a Puerta' },
  { key: 'corners', label: 'Tiros de Esquina (Córners)' },
  { key: 'fouls', label: 'Faltas Cometidas' },
  { key: 'yellowCards', label: 'Tarjetas Amarillas' },
  { key: 'redCards', label: 'Tarjetas Rojas' },
  { key: 'offsides', label: 'Fueras de Juego' },
  { key: 'saves', label: 'Paradas de Portero' },
];

type LineupPlayer = { name: string; position: string; jersey: string; isCaptain?: boolean };

const PlayerList: React.FC<{ title: string; players: LineupPlayer[] }> = ({ title, players }) => (
  <>
    <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mt-4 mb-2">{title}</div>
    <ul className="space-y-1.5 text-xs">
      {players.map((player) => (
        <li
          key={`${player.jersey}-${player.name}`}
          className="flex items-center justify-between p-2 bg-[#121c2d] rounded-lg border border-slate-750"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 text-center font-mono font-bold text-sky-300">{player.jersey}</span>
            <span className="font-medium text-white truncate">{player.name}</span>
            {player.isCaptain && (
              <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 rounded font-bold">
                C
              </span>
            )}
          </div>
          <span className="text-[10px] font-mono text-slate-400">{player.position}</span>
        </li>
      ))}
    </ul>
  </>
);

const LineupCard: React.FC<{
  team: string;
  formation?: string;
  coach?: string;
  starters: LineupPlayer[];
  bench?: LineupPlayer[];
}> = ({ team, formation, coach, starters, bench }) => (
  <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
    <div className="flex items-center justify-between gap-2">
      <h4 className="font-bold text-white text-sm">{team}</h4>
      <span className="text-[11px] text-slate-400">
        {[formation, coach && `DT: ${coach}`].filter(Boolean).join(' • ')}
      </span>
    </div>
    <PlayerList title="Once Titular" players={starters} />
    {bench && bench.length > 0 && <PlayerList title="Suplentes" players={bench} />}
  </div>
);

const FormBadges: React.FC<{ results?: VerifiedHistoricalMatch[] }> = ({ results = [] }) => (
  <div className="flex gap-0.5">
    {results.map((item) => (
      <span
        key={item.eventId}
        className={`w-3.5 h-3.5 rounded text-[8px] font-bold flex items-center justify-center text-white ${
          item.outcomeForTeam === 'W' ? 'bg-emerald-600' : item.outcomeForTeam === 'D' ? 'bg-slate-600' : 'bg-rose-600'
        }`}
      >
        {item.outcomeForTeam === 'W' ? 'G' : item.outcomeForTeam === 'D' ? 'E' : 'P'}
      </span>
    ))}
  </div>
);

const OddBox: React.FC<{ label: string; odd: number }> = ({ label, odd }) => (
  <div className="bg-[#121c2d] rounded-xl p-3 border border-slate-750 text-center">
    <div className="text-xs font-semibold text-slate-300">{label}</div>
    <div className="text-xl font-extrabold text-sky-300 font-mono mt-1">{odd.toFixed(2)}</div>
    <div className="text-[10px] text-slate-400 mt-1">{Math.round(100 / odd)}% probabilidad implícita</div>
  </div>
);

export const FlashscoreDetailModal: React.FC<FlashscoreDetailModalProps> = ({
  match,
  isOpen,
  onClose,
  initialTab,
}) => {
  if (!isOpen || !match) return null;

  const [isLoadingSummary, setIsLoadingSummary] = useState<boolean>(true);

  React.useEffect(() => {
    if (isOpen) {
      setIsLoadingSummary(true);
      const timer = setTimeout(() => setIsLoadingSummary(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen, match?.id]);

  const [dossier, setDossier] = useState<VerifiedMatchDossier | null>(null);
  const [isLoadingDossier, setIsLoadingDossier] = useState<boolean>(true);

  React.useEffect(() => {
    setDossier(null);
    if (!match.leagueSlug) {
      setIsLoadingDossier(false);
      return;
    }
    const controller = new AbortController();
    setIsLoadingDossier(true);
    fetchMatchDossier(match.leagueSlug, match.id, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      setDossier(data);
      setIsLoadingDossier(false);
    });
    return () => controller.abort();
  }, [match.id, match.leagueSlug]);

  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';

  const [activeTab, setActiveTab] = useState<DetailTab>(
    initialTab ?? (isLive || isFinished ? 'events' : 'markets')
  );

  const leagueMeta = getLeagueMeta(match.league, match.leagueCode);

  const kickoffTime = formatColombia12h(match.kickoffTime || '3:00 PM');

  const odds = match.odds;
  const official = dossier?.officialMatchStats;
  const rosters = match.rosters ?? official?.rosters;
  const matchEvents = match.events?.length ? match.events : official?.events ?? [];
  // The dossier adds sources (xG) to what the scoreboard brings
  const stats = official?.stats ?? match.detailedStats;
  const statRows = STAT_ROWS.flatMap(({ key, label, suffix }) => {
    const values = stats?.[key];
    return values ? [{ label, suffix, values }] : [];
  });
  const minuteLabel = match.minute ? ` ${match.minute}'` : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-[#141d2e] rounded-2xl border border-slate-750 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-slate-100 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {isLoadingSummary && (
          <div className="absolute inset-0 z-50 bg-[#080D18]/90 backdrop-blur-md flex flex-col items-center justify-center gap-3 text-sky-200">
            <div className="w-9 h-9 border-3 border-sky-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-bold tracking-tight">Cargando información del encuentro...</span>
          </div>
        )}
        {/* Modal Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-750 flex items-center justify-between bg-[#0f1725]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-white bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-md text-xs shadow-xs">
              <span>{leagueMeta.icon}</span>
              <span>{leagueMeta.shortName}</span>
            </span>
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              🇨🇴 {kickoffTime} {match.stadium ? `• ${match.stadium}` : ''}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Match Scoreboard Banner */}
        <div className="px-6 py-5 bg-[#162236] border-b border-slate-750">
          <div className="grid grid-cols-12 items-center">
            {/* Home Team */}
            <div className="col-span-5 flex flex-col items-center sm:flex-row sm:items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-[#0f1725] border border-slate-700 flex items-center justify-center font-bold text-white shadow-xs overflow-hidden shrink-0">
                {match.homeTeam.logo ? (
                  <img
                    src={match.homeTeam.logo}
                    alt={match.homeTeam.name}
                    className="w-full h-full object-contain p-2"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  match.homeTeam.shortName || match.homeTeam.name.substring(0, 3).toUpperCase()
                )}
              </div>
              <div className="text-center sm:text-left min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
                  {match.homeTeam.name}
                </h3>
                <div className="flex items-center justify-center sm:justify-start gap-1 mt-1 text-xs text-slate-400">
                  {dossier?.home.last5Overall.length ? <span>Forma:</span> : null}
                  <FormBadges results={dossier?.home.last5Overall} />
                </div>
              </div>
            </div>

            {/* Center Status / Score */}
            <div className="col-span-2 text-center flex flex-col items-center">
              {isLive || isFinished ? (
                <>
                  <div className="px-4 py-1.5 bg-slate-900 border border-slate-700 text-white rounded-xl font-mono font-extrabold text-2xl shadow-inner tracking-wider">
                    {match.homeScore ?? 0} - {match.awayScore ?? 0}
                  </div>
                  <span className={`text-[11px] font-bold mt-1.5 flex items-center gap-1.5 ${
                    isLive ? 'text-sky-400 animate-pulse' : 'text-slate-400'
                  }`}>
                    {isLive && <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping"></span>}
                    {isLive ? `EN VIVO${minuteLabel}` : 'Finalizado'}
                  </span>
                </>
              ) : (
                <>
                  <div className="px-3.5 py-1.5 bg-[#0f2442] text-sky-200 border border-sky-500/50 rounded-xl font-mono font-bold text-xs shadow-xs flex flex-col items-center">
                    <span className="text-[10px] text-sky-300 font-extrabold tracking-wider">PREVIEW</span>
                    <span className="text-white text-sm mt-0.5">{kickoffTime}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium mt-1">
                    🇨🇴 Hora Colombia
                  </span>
                </>
              )}
            </div>

            {/* Away Team */}
            <div className="col-span-5 flex flex-col-reverse items-center sm:flex-row sm:items-center sm:justify-end gap-3 text-center sm:text-right">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
                  {match.awayTeam.name}
                </h3>
                <div className="flex items-center justify-center sm:justify-end gap-1 mt-1 text-xs text-slate-400">
                  <FormBadges results={dossier?.away.last5Overall} />
                  {dossier?.away.last5Overall.length ? <span>:Forma</span> : null}
                </div>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-[#0f1725] border border-slate-700 flex items-center justify-center font-bold text-white shadow-xs overflow-hidden shrink-0">
                {match.awayTeam.logo ? (
                  <img
                    src={match.awayTeam.logo}
                    alt={match.awayTeam.name}
                    className="w-full h-full object-contain p-2"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  match.awayTeam.shortName || match.awayTeam.name.substring(0, 3).toUpperCase()
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-5 border-b border-slate-750 bg-[#0f1725] overflow-x-auto text-xs font-semibold scrollbar-none">
          {isLive && (
            <button
              onClick={() => setActiveTab('events')}
              className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'events'
                  ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 text-sky-400" />
              En Vivo & Resumen
            </button>
          )}
          {isLive && (
            <button
              onClick={() => setActiveTab('stats')}
              className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'stats'
                  ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <TrendingUp className="w-4 h-4 text-sky-400" />
              Estadísticas
            </button>
          )}
          <button
            onClick={() => setActiveTab('markets')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'markets'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <BarChart2 className="w-4 h-4 text-sky-400" />
            Mercados & Cuotas
          </button>
          <button
            onClick={() => setActiveTab('lineups')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'lineups'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4 text-sky-400" />
            Alineaciones
          </button>
          <button
            onClick={() => setActiveTab('form')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'form'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4 text-sky-400" />
            Forma & Modelo
          </button>
          <button
            onClick={() => setActiveTab('referee')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'referee'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-sky-400" />
            Árbitro & Disciplina
          </button>
          <button
            onClick={() => setActiveTab('h2h')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'h2h'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <History className="w-4 h-4 text-sky-400" />
            Cara a Cara (H2H)
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB: EN VIVO / RESUMEN (TIMELINE) */}
          {activeTab === 'events' && (
            <div className="space-y-4">
              <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-750">
                  <h4 className="font-bold text-white text-sm flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400"></span>
                    Cronología del Partido y Eventos Oficiales
                  </h4>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {isLive ? `En vivo${minuteLabel}` : isFinished ? 'Partido Finalizado' : 'Próximamente en vivo'}
                  </span>
                </div>

                {matchEvents.length > 0 ? (
                  <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-700">
                    {matchEvents.map((ev, idx) => {
                      const isHome = ev.team === 'home';
                      const type = ev.type.toLowerCase();
                      const isGoal = type.includes('goal') || type.includes('penalty - scored');
                      const isYellow = type.includes('yellow');
                      const isRed = type.includes('red card');
                      const isSub = type.includes('substitution');

                      return (
                        <div key={idx} className="relative flex items-start gap-3 text-xs">
                          {/* Dot / Icon badge */}
                          <div className={`absolute -left-6 mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shadow-xs ${
                            isGoal
                              ? 'bg-emerald-500 text-white'
                              : isYellow
                              ? 'bg-amber-500 text-slate-900 font-black'
                              : isRed
                              ? 'bg-rose-600 text-white'
                              : isSub
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-700 text-slate-200'
                          }`}>
                            {isGoal ? '⚽' : isYellow ? '🟨' : isRed ? '🟥' : isSub ? '🔄' : '•'}
                          </div>

                          {/* Event card */}
                          <div className={`flex-1 p-3 rounded-xl border ${
                            isHome
                              ? 'bg-[#121c2d] border-sky-500/30'
                              : 'bg-[#151f30] border-slate-700'
                          }`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-sky-400 text-xs">
                                {ev.minute}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-400">
                                {ev.team && (isHome ? match.homeTeam.name : match.awayTeam.name)}
                              </span>
                            </div>

                            <div className="font-bold text-white text-xs mt-1">
                              {ev.text}
                            </div>

                            {ev.player && (
                              <div className="text-[11px] text-slate-300 mt-0.5">
                                Jugador: <strong className="text-white">{ev.player}</strong>
                                {ev.assist && <span className="text-slate-400"> (Asist: {ev.assist})</span>}
                              </div>
                            )}

                            {ev.subIn && ev.subOut && (
                              <div className="flex items-center gap-3 text-[11px] mt-1 text-slate-300">
                                <span className="text-emerald-400 flex items-center gap-0.5">
                                  <ArrowUpRight className="w-3.5 h-3.5" /> Entra: <strong>{ev.subIn}</strong>
                                </span>
                                <span className="text-rose-400 flex items-center gap-0.5">
                                  <ArrowDownRight className="w-3.5 h-3.5" /> Sale: <strong>{ev.subOut}</strong>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 text-center text-slate-400 text-xs">
                    {isLive || isFinished ? 'No hay eventos disponibles para este partido.' : 'El partido aún no ha iniciado.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: STATS COMPARISON */}
          {activeTab === 'stats' && (
            <div className="bg-[#182337] rounded-xl p-4 border border-slate-750 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sky-400">{match.homeTeam.name}</span>
                <span className="font-bold text-slate-300">{match.awayTeam.name}</span>
              </div>
              {statRows.length === 0 && <p className="text-slate-400">Estadísticas no disponibles.</p>}
              {statRows.map(({ label, suffix = '', values: [home, away] }) => (
                <div key={label}>
                  <div className="flex justify-between font-bold text-slate-200 mb-1 font-mono">
                    <span className="text-sky-300">{home}{suffix}</span>
                    <span className="font-sans font-semibold text-slate-400">{label}</span>
                    <span>{away}{suffix}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden flex">
                    {home + away > 0 && (
                      <>
                        <div className="bg-sky-500 h-full" style={{ width: `${(home / (home + away)) * 100}%` }} />
                        <div className="bg-slate-600 h-full flex-1" />
                      </>
                    )}
                  </div>
                </div>
              ))}
              {stats?.source && <p className="text-[11px] text-slate-400">Fuente: {stats.source}</p>}
            </div>
          )}

          {/* TAB: LINEUPS */}
          {activeTab === 'lineups' &&
            (rosters ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <LineupCard
                  team={match.homeTeam.name}
                  formation={rosters.formationHome}
                  coach={rosters.coachHome}
                  starters={rosters.home}
                  bench={rosters.benchHome}
                />
                <LineupCard
                  team={match.awayTeam.name}
                  formation={rosters.formationAway}
                  coach={rosters.coachAway}
                  starters={rosters.away}
                  bench={rosters.benchAway}
                />
              </div>
            ) : (
              <p className="bg-[#182337] rounded-xl p-4 border border-slate-750 text-xs text-slate-400">
                {isLoadingDossier ? 'Consultando alineaciones...' : 'Alineaciones no disponibles.'}
              </p>
            ))}

          {/* TAB: MARKETS & ODDS */}
          {activeTab === 'markets' &&
            (odds ? (
              <div className="bg-[#182337] rounded-xl p-4 border border-slate-750 space-y-4">
                <h4 className="font-bold text-white text-sm">Resultado Final (1X2)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <OddBox label={`Victoria ${match.homeTeam.name}`} odd={odds.home} />
                  <OddBox label="Empate (X)" odd={odds.draw} />
                  <OddBox label={`Victoria ${match.awayTeam.name}`} odd={odds.away} />
                </div>
                {odds.over25 && odds.under25 && (
                  <>
                    <h4 className="font-bold text-white text-sm">Línea de Goles (2.5)</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <OddBox label="Más de 2.5" odd={odds.over25} />
                      <OddBox label="Menos de 2.5" odd={odds.under25} />
                    </div>
                  </>
                )}
                <p className="text-[11px] text-slate-400">Fuente: {odds.provider}, vía ESPN</p>
              </div>
            ) : (
              <p className="bg-[#182337] rounded-xl p-4 border border-slate-750 text-xs text-slate-400">
                Cuotas no disponibles para este partido.
              </p>
            ))}

          {(activeTab === 'form' || activeTab === 'referee' || activeTab === 'h2h') && (
            <DossierPanel section={activeTab} match={match} dossier={dossier} isLoading={isLoadingDossier} />
          )}
        </div>

        {/* Modal Bottom Close Bar */}
        <div className="px-5 py-3 border-t border-slate-750 bg-[#0f1725] flex items-center justify-between text-xs text-slate-400">
          <span>VortexTips Analytics • Análisis imparcial de datos deportivos</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
