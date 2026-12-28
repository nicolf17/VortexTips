import React, { useState } from 'react';
import {
  ArrowLeft,
  ShieldAlert,
  BarChart2,
  Users,
  History,
  TrendingUp,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { Match, StatPair } from '../types/football';
import { getLeagueMeta } from '../utils/leagueUtils';
import { formatColombia12h } from '../utils/dateUtils';
import { formatOdd, formatStat, impliedProbabilities, NOT_AVAILABLE, oddsSource } from '../utils/format';
import { useFullPage } from '../utils/useFullPage';
import { useMatchSummary } from '../utils/useMatchSummary';
import { CountryFlag } from './CountryFlag';
import { FormBadges } from './FormBadges';
import { H2HList } from './H2HList';
import { AiAnalysis } from './AiAnalysis';
import { ExtraMarkets } from './ExtraMarkets';
import { RefereeStats } from './RefereeStats';
import { TrendsTab } from './TrendsTab';
import { ColorBand, LiveScore, TeamCrest } from './Visuals';
import { pairColors } from '../utils/teamColors';
import { PicksStore } from '../utils/usePicks';

interface FlashscoreDetailModalProps {
  match: Match | null;
  isOpen: boolean;
  onClose: () => void;
  picks: PicksStore;
}

export const FlashscoreDetailModal: React.FC<FlashscoreDetailModalProps> = ({ match, isOpen, onClose, picks }) =>
  isOpen && match ? <MatchDetail key={match.id} match={match} onClose={onClose} picks={picks} /> : null;

const EVENT_ICONS: Record<string, string> = {
  goal: '⚽',
  penalty_missed: '❌',
  yellow_card: '🟨',
  red_card: '🟥',
  sub: '🔄',
  var: '📺',
};

const StatRow: React.FC<{ label: string; pair?: StatPair; suffix?: string }> = ({ label, pair, suffix = '' }) => {
  const [home, away] = pair || [null, null];
  const hasBoth = home !== null && away !== null;
  const share = hasBoth && home + away > 0 ? (home / (home + away)) * 100 : 50;
  return (
    <div>
      <div className="flex justify-between items-baseline gap-2 font-bold text-slate-200 mb-1">
        {hasBoth ? (
          <>
            <span className="text-sky-300 font-mono">{formatStat(home, suffix)}</span>
            <span className="font-semibold text-slate-400">{label}</span>
            <span className="font-mono">{formatStat(away, suffix)}</span>
          </>
        ) : (
          <>
            <span className="font-semibold text-slate-400">{label}</span>
            <span className="font-medium text-slate-400">{NOT_AVAILABLE}</span>
          </>
        )}
      </div>
      {hasBoth && (
        <div className="w-full h-2 bg-slate-600 rounded-full overflow-hidden">
          <div className="bg-sky-500 h-full" style={{ width: `${share}%` }} />
        </div>
      )}
    </div>
  );
};

type Rosters = NonNullable<Match['rosters']>;

const Lineup: React.FC<{
  team: string;
  formation?: string;
  coach?: string;
  starters?: Rosters['home'];
  bench?: Rosters['benchHome'];
  isLoading: boolean;
}> = ({ team, formation, coach, starters = [], bench = [], isLoading }) => (
  <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
    <div className="pb-3 border-b border-slate-750 mb-3">
      <h4 className="font-bold text-white text-sm">{team}</h4>
      <div className="text-[11px] text-slate-400 mt-0.5">
        Formación: <strong className="text-sky-300">{formation || NOT_AVAILABLE}</strong> • DT: {coach || NOT_AVAILABLE}
      </div>
    </div>
    {starters.length === 0 ? (
      <p className="text-xs text-slate-300 py-2">{isLoading ? 'Cargando...' : `Alineación: ${NOT_AVAILABLE.toLowerCase()}`}</p>
    ) : (
      [
        { title: 'Titulares', players: starters },
        { title: 'Suplentes', players: bench },
      ].map(({ title, players }) =>
        players.length === 0 ? null : (
          <div key={title} className="mb-3">
            <div className="text-[11px] font-bold text-slate-400 mb-1.5">{title}</div>
            <ul className="space-y-1 text-xs">
              {players.map((player, idx) => (
                <li key={idx} className="flex items-center justify-between gap-2 p-1.5 bg-[#121c2d] rounded-md">
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center font-mono font-bold text-sky-300">{player.jersey}</span>
                    <span className="text-white truncate">{player.name}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">{player.position}</span>
                </li>
              ))}
            </ul>
          </div>
        )
      )
    )}
  </div>
);

const OddCard: React.FC<{ label: string; odd: number | null | undefined; probability?: number }> = ({
  label,
  odd,
  probability,
}) => (
  <div className="bg-[#121c2d] rounded-xl p-3 border border-slate-750 text-center">
    <div className="text-xs font-semibold text-slate-300">{label}</div>
    {typeof odd === 'number' ? (
      <div className="text-xl font-extrabold text-sky-300 font-mono mt-1">{formatOdd(odd)}</div>
    ) : (
      <div className="text-xs font-medium text-slate-400 mt-1.5">{NOT_AVAILABLE}</div>
    )}
    {probability !== undefined && (
      <div className="mt-1 text-[11px] text-slate-400">{probability}% prob. implícita</div>
    )}
  </div>
);

const MatchDetail: React.FC<{ match: Match; onClose: () => void; picks: PicksStore }> = ({
  match: initialMatch,
  onClose,
  picks,
}) => {
  const { match, isLoading, hasFailed } = useMatchSummary(initialMatch);
  const isLive = match.status === 'LIVE';
  const isFinished = match.status === 'FINISHED';
  const hasStarted = isLive || isFinished;

  const [activeTab, setActiveTab] = useState<'trends' | 'events' | 'stats' | 'lineups' | 'markets' | 'referee' | 'h2h'>(
    hasStarted ? 'events' : 'trends'
  );

  const leagueMeta = getLeagueMeta(match.league, match.leagueCode);
  const colors = pairColors(match.homeTeam, match.awayTeam);
  const kickoffTime = formatColombia12h(match.kickoffTime);
  const prob = impliedProbabilities(match.odds);
  const events = match.events || [];
  const stats = match.detailedStats;
  const goalLine = match.odds.totalLine ?? 2.5;

  useFullPage(onClose);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${match.homeTeam.name} vs ${match.awayTeam.name}`}
      className="fixed inset-0 z-50 bg-[#0d1522] text-slate-100 overflow-y-auto overflow-x-hidden"
    >
      <div className="max-w-7xl mx-auto min-h-full bg-[#141d2e] lg:border-x border-slate-750">
        {/* Modal Top Header */}
        <div className="px-3 sm:px-5 py-2.5 border-b border-slate-750 flex items-center justify-between gap-3 bg-[#0f1725]">
          <button
            onClick={onClose}
            className="flex items-center gap-2 px-2 py-1.5 -ml-1 rounded-lg text-sm font-bold text-slate-200 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" /> Volver
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-bold text-white bg-slate-800 border border-slate-700 px-2.5 py-1 rounded-md text-xs shadow-xs">
              <CountryFlag leagueCode={match.leagueCode} icon={leagueMeta.icon} className="w-4 h-2.5" />
              <span>{leagueMeta.shortName}</span>
            </span>
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              {hasStarted ? '' : `${kickoffTime} • `}Estadio: {match.stadium || NOT_AVAILABLE}
            </span>
          </div>
        </div>

        {/* Match Scoreboard Banner */}
        <ColorBand colors={colors} />
        <div className="px-3 sm:px-6 py-3 sm:py-4 bg-[#162236] border-b border-slate-750">
          <div className="grid grid-cols-12 items-center">
            {/* Home Team */}
            <div className="col-span-5 flex flex-col items-center sm:flex-row sm:items-center gap-3">
              <TeamCrest src={match.homeTeam.logo} color={colors[0]} fallback={match.homeTeam.shortName} />
              <div className="text-center sm:text-left min-w-0">
                <h3 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">
                  {match.homeTeam.name}
                </h3>
                <div className="flex items-center justify-center sm:justify-start gap-1 mt-1 text-xs text-slate-400">
                  <span>Forma:</span>
                  <FormBadges form={match.homeTeam.stats.form} />
                </div>
              </div>
            </div>

            {/* Center Status / Score */}
            <div className="col-span-2 text-center flex flex-col items-center">
              {isLive || isFinished ? (
                <>
                  <div className="px-4 py-1.5 bg-slate-900 border border-slate-700 text-white rounded-xl font-mono font-extrabold text-2xl shadow-inner tracking-wider">
                    <LiveScore value={match.homeScore} className="px-1" /> - <LiveScore value={match.awayScore} className="px-1" />
                  </div>
                  <span className={`text-[11px] font-bold mt-1.5 flex items-center gap-1.5 ${
                    isLive ? 'text-sky-400 animate-pulse' : 'text-slate-400'
                  }`}>
                    {isLive && <span className="w-2 h-2 rounded-full bg-sky-400 animate-ping"></span>}
                    {isLive ? `EN VIVO${match.minute ? ` ${match.minute}'` : ''}` : 'Finalizado'}
                  </span>
                </>
              ) : (
                <>
                  <div className="px-3.5 py-1.5 bg-[#0f2442] text-sky-200 border border-sky-500/50 rounded-xl font-mono font-bold text-xs shadow-xs flex flex-col items-center">
                    <span className="text-white text-sm">{kickoffTime}</span>
                  </div>
                  <span className="hidden sm:block text-[11px] text-slate-400 font-medium mt-1">
                    Hora Colombia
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
                  <FormBadges form={match.awayTeam.stats.form} />
                  <span>:Forma</span>
                </div>
              </div>
              <TeamCrest src={match.awayTeam.logo} color={colors[1]} fallback={match.awayTeam.shortName} />
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="sticky top-0 z-20 flex items-center gap-1 px-2 sm:px-5 border-b border-slate-750 bg-[#0f1725] overflow-x-auto text-xs font-semibold scrollbar-none">
          {hasStarted && (
            <button
              onClick={() => setActiveTab('events')}
              className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'events'
                  ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 text-sky-400" />
              {isLive ? 'En Vivo' : 'Resumen'}
            </button>
          )}
          {hasStarted && (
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
            onClick={() => setActiveTab('trends')}
            className={`py-3 px-3.5 border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeTab === 'trends'
                ? 'border-sky-500 text-sky-200 bg-[#0e223d]'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4 text-sky-400" />
            Tendencias
          </button>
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
        <div className="p-3 sm:p-5 space-y-4 sm:space-y-6">
          {hasFailed && (
            <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded-lg p-3">
              No se pudo cargar el detalle del partido. Se muestra solo la información básica.
            </p>
          )}

          {activeTab === 'trends' ? (
            <TrendsTab match={match} store={picks} />
          ) : (
            <AiAnalysis match={match} isMatchLoading={isLoading} />
          )}

          {/* TAB: EVENTS */}
          {activeTab === 'events' && (
            <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
              <h4 className="font-bold text-white text-sm mb-3">Eventos del partido</h4>
              {events.length === 0 ? (
                <p className="text-xs text-slate-300 py-2">
                  {isLoading ? 'Cargando...' : `Eventos: ${NOT_AVAILABLE.toLowerCase()}`}
                </p>
              ) : (
                <ul className="space-y-2">
                  {events.map((ev, idx) => (
                    <li
                      key={idx}
                      className={`flex items-start gap-3 p-3 rounded-xl border text-xs bg-[#121c2d] ${
                        ev.team === 'home' ? 'border-sky-500/40' : 'border-slate-700'
                      }`}
                    >
                      <span className="font-mono font-bold text-sky-300 w-12 shrink-0">{ev.minute}</span>
                      <span className="shrink-0" aria-hidden="true">{EVENT_ICONS[ev.type] || '•'}</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white">
                          {ev.text}
                          {ev.player && <span className="font-medium text-slate-200">: {ev.player}</span>}
                        </div>
                        {ev.assist && <div className="text-slate-400 mt-0.5">Asistencia: {ev.assist}</div>}
                        {(ev.subIn || ev.subOut) && (
                          <div className="flex flex-wrap items-center gap-x-3 mt-0.5">
                            <span className="text-emerald-400 flex items-center gap-0.5">
                              <ArrowUpRight className="w-3.5 h-3.5" /> Entra: {ev.subIn || NOT_AVAILABLE}
                            </span>
                            <span className="text-rose-400 flex items-center gap-0.5">
                              <ArrowDownRight className="w-3.5 h-3.5" /> Sale: {ev.subOut || NOT_AVAILABLE}
                            </span>
                          </div>
                        )}
                      </div>
                      {ev.team && (
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {ev.team === 'home' ? match.homeTeam.shortName : match.awayTeam.shortName}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB: STATS COMPARISON */}
          {activeTab === 'stats' && (
            <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
              <div className="flex items-center justify-between gap-3 mb-4 text-xs font-bold">
                <span className="text-sky-400">{match.homeTeam.name}</span>
                <span className="text-slate-400 font-normal">{isLoading ? 'Cargando...' : 'Fuente: ESPN'}</span>
                <span className="text-slate-300 text-right">{match.awayTeam.name}</span>
              </div>
              <div className="space-y-4 text-xs">
                <StatRow label="Posesión" pair={stats?.possession} suffix="%" />
                <StatRow label="Remates" pair={stats?.shotsTotal} />
                <StatRow label="Remates a puerta" pair={stats?.shotsOnTarget} />
                <StatRow label="Remates bloqueados" pair={stats?.blockedShots} />
                <StatRow label="Córners" pair={stats?.corners} />
                <StatRow label="Pases" pair={stats?.passesTotal} />
                <StatRow label="Precisión de pase" pair={stats?.passAccuracy} suffix="%" />
                <StatRow label="Faltas" pair={stats?.fouls} />
                <StatRow label="Tarjetas amarillas" pair={stats?.yellowCards} />
                <StatRow label="Tarjetas rojas" pair={stats?.redCards} />
                <StatRow label="Fueras de juego" pair={stats?.offsides} />
                <StatRow label="Paradas" pair={stats?.saves} />
                <StatRow label="Goles esperados (xG)" pair={stats?.xg} />
              </div>
            </div>
          )}

          {/* TAB: LINEUPS */}
          {activeTab === 'lineups' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Lineup
                team={match.homeTeam.name}
                formation={match.rosters?.formationHome}
                coach={match.rosters?.coachHome}
                starters={match.rosters?.home}
                bench={match.rosters?.benchHome}
                isLoading={isLoading}
              />
              <Lineup
                team={match.awayTeam.name}
                formation={match.rosters?.formationAway}
                coach={match.rosters?.coachAway}
                starters={match.rosters?.away}
                bench={match.rosters?.benchAway}
                isLoading={isLoading}
              />
            </div>
          )}

          {/* TAB: MARKETS & ODDS */}
          {activeTab === 'markets' && (
            <div className="space-y-4">
              <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className="font-bold text-white text-sm">Resultado final (1X2)</h4>
                  <span className="text-[11px] text-slate-400">{oddsSource(match.odds)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <OddCard label={match.homeTeam.name} odd={match.odds.home} probability={prob?.home} />
                  <OddCard label="Empate" odd={match.odds.draw} probability={prob?.draw} />
                  <OddCard label={match.awayTeam.name} odd={match.odds.away} probability={prob?.away} />
                </div>
              </div>
              <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
                <h4 className="font-bold text-white text-sm mb-3">Total de goles</h4>
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <OddCard label={`Más de ${goalLine}`} odd={match.odds.totalOver} />
                  <OddCard label={`Menos de ${goalLine}`} odd={match.odds.totalUnder} />
                </div>
              </div>
              <ExtraMarkets match={match} />
            </div>
          )}

          {/* TAB: REFEREE */}
          {activeTab === 'referee' && (
            <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
              <div className="text-[11px] text-slate-400">Árbitro designado</div>
              <h4 className="font-bold text-white text-base mb-4">
                {match.refereeInfo?.name || (isLoading ? 'Cargando...' : NOT_AVAILABLE)}
              </h4>
              {match.leagueSlug && <RefereeStats leagueSlug={match.leagueSlug} assigned={match.refereeInfo?.name} />}
            </div>
          )}

          {/* TAB: H2H */}
          {activeTab === 'h2h' && (
            <div className="bg-[#182337] rounded-xl p-4 border border-slate-750">
              <h4 className="font-bold text-white text-sm mb-3">Enfrentamientos anteriores</h4>
              <H2HList items={match.h2h} isLoading={isLoading} />
            </div>
          )}
        </div>

        <p className="px-5 pb-6 text-xs text-slate-400">Datos: ESPN</p>
      </div>
    </div>
  );
};
