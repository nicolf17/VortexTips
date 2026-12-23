import React, { useEffect, useMemo, useState } from 'react';
import { Flame, ChevronRight } from 'lucide-react';
import { Match, VerifiedMatchDossier } from '../types/football';
import { fetchMatchDossier } from '../services/api';
import { getLeagueMeta } from '../utils/leagueUtils';
import { getDynamicDaysCarousel, getTodayTabInfo, formatColombia12h } from '../utils/dateUtils';
import { CountryFlag } from './CountryFlag';

interface DayRadarBannerProps {
  selectedDate?: string;
  onOpenRadarAnalysis: (match: Match) => void;
  matches?: Match[];
}

const RADAR_SIZE = 4;
const LEAGUE_PRIORITY = ['UCL', 'COL', 'EPL', 'ESP', 'ITA', 'GER', 'LIB'];
const priorityOf = (match: Match) => {
  const index = LEAGUE_PRIORITY.indexOf(match.leagueCode);
  return index === -1 ? LEAGUE_PRIORITY.length : index;
};

const Estimate: React.FC<{ label: string; value: number | null }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-2 text-xs">
    <span className="text-slate-300 truncate">{label}</span>
    <strong className="font-mono text-white">{value === null ? 'N/D' : `${value}%`}</strong>
  </div>
);

const RadarEstimates: React.FC<{ match: Match; dossier: VerifiedMatchDossier | null | undefined }> = ({
  match,
  dossier,
}) => {
  if (dossier === undefined) return <p className="text-xs text-slate-400">Consultando datos verificados...</p>;
  if (!dossier) return <p className="text-xs text-slate-400">Datos verificados no disponibles.</p>;
  const { modelEstimates: model, home, away, h2h } = dossier;
  if (!model.sampleAdequate) return <p className="text-xs text-slate-400">{model.sampleNote}</p>;
  return (
    <div className="space-y-1.5">
      <Estimate label={match.homeTeam.name} value={model.homeWinProb} />
      <Estimate label="Empate" value={model.drawProb} />
      <Estimate label={match.awayTeam.name} value={model.awayWinProb} />
      <Estimate label="Más de 2.5 goles" value={model.over25Prob} />
      <Estimate label="Ambos marcan" value={model.bttsProb} />
      <p className="text-[11px] text-slate-400 pt-1">
        Muestra: {home.overallMetrics.sampleSize} y {away.overallMetrics.sampleSize} partidos • {h2h.matches.length} H2H
      </p>
    </div>
  );
};

export const DayRadarBanner: React.FC<DayRadarBannerProps> = ({ selectedDate, onOpenRadarAnalysis, matches = [] }) => {
  const day = getDynamicDaysCarousel().find((d) => d.label === selectedDate) || getTodayTabInfo();

  const radarMatches = useMemo(
    () =>
      matches
        .filter((m) => m.dateKey === day.dateKey && m.status === 'SCHEDULED' && m.leagueSlug)
        .sort((a, b) => priorityOf(a) - priorityOf(b) || a.id.localeCompare(b.id))
        .slice(0, RADAR_SIZE),
    [matches, day.dateKey]
  );

  // undefined = still loading, null = could not be verified
  const [dossiers, setDossiers] = useState<Record<string, VerifiedMatchDossier | null>>({});

  useEffect(() => {
    const controller = new AbortController();
    radarMatches.forEach((match) => {
      fetchMatchDossier(match.leagueSlug!, match.id, controller.signal).then((dossier) => {
        if (!controller.signal.aborted) setDossiers((prev) => ({ ...prev, [match.id]: dossier }));
      });
    });
    return () => controller.abort();
  }, [radarMatches]);

  if (radarMatches.length === 0) return null;

  return (
    <div className="bg-[#172032] rounded-2xl border border-slate-750 shadow-sm p-4 sm:p-5 mb-6 text-slate-100">
      <div className="flex items-center gap-3 pb-4 border-b border-slate-750">
        <div className="w-10 h-10 rounded-xl bg-[#0c1f38] border border-sky-500/40 flex items-center justify-center shrink-0">
          <Flame className="w-5 h-5 text-sky-400" />
        </div>
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
            Radar de la Jornada • {day.dayName} ({day.label})
          </h2>
          <p className="text-xs text-slate-400 font-medium">
            Estimaciones del modelo a partir de resultados recientes verificados. No son recomendaciones de apuesta.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-4">
        {radarMatches.map((match) => {
          const league = getLeagueMeta(match.league, match.leagueCode);
          return (
            <div
              key={match.id}
              className="bg-[#1a2436] rounded-xl border border-slate-700/80 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 font-medium">
                  <span className="flex items-center gap-1.5 truncate">
                    <CountryFlag
                      country={league.country}
                      leagueCode={match.leagueCode}
                      icon={league.icon}
                      className="w-4 h-2.5 shadow-2xs"
                    />
                    <span className="truncate">{league.shortName}</span>
                  </span>
                  <span className="font-mono shrink-0">{formatColombia12h(match.kickoffTime)}</span>
                </div>
                <h3 className="font-bold text-white text-sm mt-1 mb-3">
                  {match.homeTeam.name} vs {match.awayTeam.name}
                </h3>
                <RadarEstimates match={match} dossier={dossiers[match.id]} />
              </div>
              <button
                type="button"
                onClick={() => onOpenRadarAnalysis(match)}
                className="w-full py-2 px-3 bg-[#0e2747] hover:bg-[#153866] border border-sky-500/50 text-sky-100 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Ver Análisis Estadístico</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
