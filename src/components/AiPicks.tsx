import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { AiPick, Match, MatchPicksResponse, MatchTrends, TrendCandidate } from '../types/football';
import { requestMatchPicks } from '../services/api';
import { formatOdd, NOT_AVAILABLE } from '../utils/format';
import { buildCandidates, isWorthShowing, neededPercent, percent } from '../utils/trends';
import { PicksStore } from '../utils/usePicks';
import { SavePick } from './SavePick';
import { HitBar } from './Visuals';

/** "14 de 20 (70%)" next to what the odd needs. */
export const CandidateFacts: React.FC<{ candidate: Pick<TrendCandidate, 'hits' | 'games' | 'odd'> }> = ({ candidate: c }) => (
  <>
  <span className="block text-xs text-slate-300">
    Se cumplió en <strong className="text-white">{c.hits} de {c.games} ({percent(c)}%)</strong>
    {' • '}
    {c.odd ? (
      <>
        cuota <strong className="text-white">{formatOdd(c.odd)}</strong>, necesita {neededPercent(c.odd)}%
      </>
    ) : (
      `cuota: ${NOT_AVAILABLE.toLowerCase()}`
    )}
  </span>
  <HitBar tally={c} odd={c.odd} />
  </>
);

/** Asked as soon as the trends open. The record shows at once; the AI choice replaces it when it arrives. */
export const AiPicks: React.FC<{ match: Match; trends: MatchTrends; store: PicksStore }> = ({ match, trends, store }) => {
  const [result, setResult] = useState<MatchPicksResponse | null>(null);
  const [error, setError] = useState<string>('');
  const [attempt, setAttempt] = useState<number>(0);

  const strongest = useMemo<AiPick[]>(
    () =>
      buildCandidates(trends, match.odds, match.homeTeam.name, match.awayTeam.name)
        .filter(isWorthShowing)
        .slice(0, 3)
        .map((candidate) => ({ candidate, reason: '', risk: '' })),
    [trends, match.id]
  );

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError('');
    requestMatchPicks(match)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'No se pudo conectar con la IA.'));
    return () => {
      cancelled = true;
    };
  }, [match.id, attempt]);

  const isLoading = !result && !error;
  const isAi = Boolean(result?.isGeneratedByAI);
  const picks = isAi ? result!.picks : strongest;

  return (
    <section className="bg-[#182337] rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-bold text-white text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          Análisis con IA
        </h4>
        {!isLoading && !isAi && strongest.length > 0 && (
          <button
            type="button"
            onClick={() => setAttempt(attempt + 1)}
            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg cursor-pointer"
          >
            Reintentar
          </button>
        )}
      </div>
      <p role="status" className={`text-xs ${isLoading || isAi ? 'text-slate-300' : 'text-amber-200'}`}>
        {isAi
          ? 'Lo que elige la IA entre los mercados con mejor historial.'
          : isLoading
            ? strongest.length > 0
              ? 'La IA está analizando. Mientras tanto, lo más fuerte del historial:'
              : 'La IA está analizando...'
            : error || result?.warning}
      </p>
      {picks.length > 0 && (
        <>
          {/* On phones the picks slide sideways so the chart stays close */}
          <ul className="flex lg:flex-col gap-3 overflow-x-auto snap-x pb-1 lg:pb-0">
            {picks.map(({ candidate, reason, risk }) => (
              <li
                key={candidate.label}
                className="w-[82%] sm:w-[45%] lg:w-auto shrink-0 snap-start bg-[#121c2d] rounded-lg p-3 space-y-1.5"
              >
                <p className="font-bold text-white text-sm">{candidate.label}</p>
                <CandidateFacts candidate={candidate} />
                {candidate.parts.length > 1 && (
                  <p className="text-xs text-slate-400">
                    {candidate.parts.map((p) => `${p.label}: ${p.hits} de ${p.games}`).join(' • ')}
                  </p>
                )}
                {reason && <p className="text-xs text-slate-200">{reason}</p>}
                {risk && <p className="text-xs text-amber-200">En contra: {risk}</p>}
                <SavePick
                  match={match} selection={candidate.selection} tally={candidate} odd={candidate.odd} store={store}
                  source={isAi ? 'ia' : 'manual'}
                />
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-400">
            Sobre los últimos 10 partidos de cada equipo. Que algo se haya cumplido antes no garantiza que se repita.
          </p>
        </>
      )}
    </section>
  );
};
