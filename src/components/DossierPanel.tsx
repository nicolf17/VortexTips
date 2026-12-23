import React from 'react';
import { Match, VerifiedHistoricalMatch, VerifiedMatchDossier, VerifiedTeamSummary } from '../types/football';
import { getLocalizedTeamName } from '../utils/localization';

interface DossierPanelProps {
  section: 'form' | 'referee' | 'h2h';
  match: Match;
  dossier: VerifiedMatchDossier | null;
  isLoading: boolean;
}

const CARD = 'bg-[#182337] rounded-xl p-4 border border-slate-750';
const ROW = 'bg-[#121c2d] rounded-lg border border-slate-750';
const OUTCOME = {
  W: { label: 'G', className: 'bg-emerald-600' },
  D: { label: 'E', className: 'bg-slate-600' },
  L: { label: 'P', className: 'bg-rose-600' },
};

const show = (value: number | null | undefined, suffix = '') =>
  value === null || value === undefined ? 'N/D' : `${value}${suffix}`;

const Tile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className={`${ROW} p-3 text-center`}>
    <div className="text-[11px] text-slate-400">{label}</div>
    <div className="text-lg font-extrabold text-white font-mono mt-0.5">{value}</div>
  </div>
);

const ResultRow: React.FC<{ item: VerifiedHistoricalMatch; showOutcome?: boolean }> = ({ item, showOutcome }) => {
  const outcome = showOutcome && item.outcomeForTeam ? OUTCOME[item.outcomeForTeam] : null;
  return (
    <div className={`${ROW} flex items-center gap-2.5 p-2.5 text-xs`}>
      {outcome && (
        <span className={`${outcome.className} w-5 h-5 rounded flex items-center justify-center font-bold text-white shrink-0`}>
          {outcome.label}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-white">
          {getLocalizedTeamName(item.homeTeamName)} {item.homeScore}-{item.awayScore}{' '}
          {getLocalizedTeamName(item.awayTeamName)}
        </div>
        <div className="text-[11px] text-slate-400">
          {item.dateFormatted} • {item.competition}
        </div>
      </div>
    </div>
  );
};

const TeamCard: React.FC<{ name: string; team: VerifiedTeamSummary }> = ({ name, team }) => {
  const { standings, overallMetrics: metrics, absences } = team;
  return (
    <div className={`${CARD} space-y-3`}>
      <div>
        <h4 className="font-bold text-white text-sm">{name}</h4>
        <p className="text-[11px] text-slate-400 mt-0.5">
          {standings
            ? `${standings.rank ? `${standings.rank}.º • ` : ''}${standings.points} pts en ${standings.played} PJ`
            : 'Clasificación no disponible'}
          {team.restDays !== null && ` • ${team.restDays} días de descanso`}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile label="Goles a favor / partido" value={show(metrics.goalsForAvg)} />
        <Tile label="Goles en contra / partido" value={show(metrics.goalsAgainstAvg)} />
      </div>
      <div className="space-y-2">
        {team.last5Overall.length > 0 ? (
          team.last5Overall.map((item) => <ResultRow key={item.eventId} item={item} showOutcome />)
        ) : (
          <p className="text-xs text-slate-400">Sin partidos recientes verificados.</p>
        )}
      </div>
      <div className="text-xs">
        <strong className="text-white">Bajas</strong>
        {absences.items.length > 0 ? (
          <ul className="mt-1 space-y-1 text-slate-300">
            {absences.items.map((item) => (
              <li key={`${item.playerName}-${item.reasonLabel}`}>
                {item.playerName}: {item.reasonLabel}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-slate-400">{absences.note}</p>
        )}
      </div>
    </div>
  );
};

export const DossierPanel: React.FC<DossierPanelProps> = ({ section, match, dossier, isLoading }) => {
  if (isLoading || !dossier) {
    return (
      <div className={`${CARD} text-xs text-slate-400`} role="status">
        {isLoading
          ? 'Consultando datos verificados del partido...'
          : 'No hay datos verificados disponibles para este partido.'}
      </div>
    );
  }

  if (section === 'referee') {
    const { referee } = dossier;
    return (
      <div className={CARD}>
        <h4 className="font-bold text-white text-base">{referee.name}</h4>
        {referee.country && <p className="text-xs text-slate-400">{referee.country}</p>}
        {referee.state === 'VERIFIED' && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-4">
            <Tile label="Partidos" value={show(referee.matchesCount)} />
            <Tile label="Amarillas / partido" value={show(referee.yellowAvg)} />
            <Tile label="Rojas totales" value={show(referee.redTotal)} />
            <Tile label="Faltas / partido" value={show(referee.foulsAvg)} />
            <Tile label="Penaltis / partido" value={show(referee.penaltiesAvg)} />
          </div>
        )}
        <p className="mt-4 text-xs text-slate-300 leading-relaxed">{referee.trendDescription}</p>
      </div>
    );
  }

  if (section === 'h2h') {
    return (
      <div className={`${CARD} space-y-2`}>
        <h4 className="font-bold text-white text-sm">Historial Reciente de Enfrentamientos Directos</h4>
        <p className="text-xs text-slate-400">{dossier.h2h.note}</p>
        {dossier.h2h.matches.map((item) => (
          <ResultRow key={item.eventId} item={item} />
        ))}
      </div>
    );
  }

  const model = dossier.modelEstimates;
  return (
    <div className="space-y-4">
      <div className={`${CARD} space-y-3`}>
        <h4 className="font-bold text-white text-sm">Estimación del modelo</h4>
        {model.sampleAdequate && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Tile label="Local" value={show(model.homeWinProb, '%')} />
            <Tile label="Empate" value={show(model.drawProb, '%')} />
            <Tile label="Visitante" value={show(model.awayWinProb, '%')} />
            <Tile label="Más de 2.5" value={show(model.over25Prob, '%')} />
            <Tile label="Ambos marcan" value={show(model.bttsProb, '%')} />
          </div>
        )}
        <p className="text-xs text-slate-400 leading-relaxed">
          {model.sampleNote} {model.disclaimer}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <TeamCard name={match.homeTeam.name} team={dossier.home} />
        <TeamCard name={match.awayTeam.name} team={dossier.away} />
      </div>
    </div>
  );
};
