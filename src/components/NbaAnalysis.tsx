import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Sparkles, X } from 'lucide-react';
import { NbaAnalysis as Analysis, NbaGameData, Verdict } from '../types/nba';
import { requestNbaAnalysis } from '../services/api';
import { buildProps, buildVerdicts } from '../utils/nba';
import { PickMatch, PicksStore } from '../utils/usePicks';
import { CandidateFacts } from './AiPicks';
import { SavePick } from './SavePick';
import { PlayerPhoto } from './Visuals';

const VerdictCard: React.FC<{ verdict: Verdict; chosenId: string; match: PickMatch; isAi: boolean; store: PicksStore }> = ({
  verdict, chosenId, match, isAi, store,
}) => {
  const chosen = verdict.options.find((o) => o.id === chosenId)!;
  const inFavor = verdict.facts.filter((f) => f.favors === chosen.id).length;
  const against = verdict.facts.filter((f) => f.favors !== null && f.favors !== chosen.id).length;
  return (
    <li className="bg-[#121c2d] rounded-lg p-3 space-y-2">
      <div>
        <p className="text-xs text-slate-400">{verdict.title}</p>
        <p className="font-bold text-white text-base">{chosen.label}</p>
      </div>
      <CandidateFacts candidate={chosen} />
      {against > inFavor && (
        <p className="text-xs font-semibold text-amber-200">Ojo: la IA elige esto contra la mayoría de los datos ({against} en contra, {inFavor} a favor).</p>
      )}
      <ul className="space-y-1.5">
        {verdict.facts.map((f) => {
          const [Icon, color, label] =
            f.favors === null ? [Minus, 'text-slate-400', 'Neutral'] : f.favors === chosen.id ? [Check, 'text-emerald-400', 'A favor'] : [X, 'text-amber-300', 'En contra'];
          return (
            <li key={f.text} className="flex gap-2 text-xs text-slate-200 leading-relaxed">
              <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${color}`} aria-label={label as string} />
              <span>{f.text}</span>
            </li>
          );
        })}
      </ul>
      <SavePick match={match} selection={chosen.selection} tally={chosen} odd={chosen.odd} source={isAi ? 'ia' : 'manual'} store={store} />
    </li>
  );
};

/** Asked as soon as the game opens. What the record says shows at once; the AI choice replaces it when it arrives. */
export const NbaAnalysis: React.FC<{ data: NbaGameData; date: string; match: PickMatch; store: PicksStore }> = ({ data, date, match, store }) => {
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState<string>('');
  const [attempt, setAttempt] = useState<number>(0);
  const verdicts = useMemo(() => buildVerdicts(data), [data]);
  const strongest = useMemo(() => buildProps(data).slice(0, 3), [data]);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError('');
    requestNbaAnalysis(date, data.game.id)
      .then((r) => !cancelled && setResult(r))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'No se pudo conectar con la IA.'));
    return () => {
      cancelled = true;
    };
  }, [data.game.id, attempt]);

  const isLoading = !result && !error;
  const isAi = Boolean(result?.isGeneratedByAI);
  const props = isAi ? result!.props : strongest;
  const { injuries, game } = data;

  return (
    <section className="bg-[#182337] rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-bold text-white text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" /> Análisis con IA
        </h4>
        {!isLoading && !isAi && (
          <button type="button" onClick={() => setAttempt(attempt + 1)} className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg cursor-pointer">
            Reintentar
          </button>
        )}
      </div>
      <p role="status" className={`text-xs ${isLoading || isAi ? 'text-slate-300' : 'text-amber-200'}`}>
        {isAi
          ? 'Lo que elige la IA, con los datos a favor y en contra.'
          : isLoading
            ? 'La IA está analizando. Mientras tanto, lo que indica el historial:'
            : error || result?.warning}
      </p>
      <ul className="space-y-3">
        {verdicts.map((v) => (
          <VerdictCard key={v.id} verdict={v} chosenId={(isAi && result!.choices[v.id]) || v.lean} match={match} isAi={isAi} store={store} />
        ))}
      </ul>

      <div className="space-y-1 text-xs text-slate-300">
        <p className="font-bold text-white">Lesionados</p>
        {injuries === null ? (
          <p>No disponible.</p>
        ) : (
          [game.home, game.away].map((team) => (
            <p key={team.id}>
              {team.name}:{' '}
              {injuries.filter((i) => i.teamId === team.id).map((i) => `${i.name} (${i.isOut ? 'baja' : 'en duda'})`).join(', ') || 'ninguno publicado'}
            </p>
          ))
        )}
      </div>

      {props.length > 0 && (
        <>
          <p className="font-bold text-white text-xs pt-1">Jugadores</p>
          <ul className="space-y-3">
            {props.map((c) => (
              <li key={c.id} className="bg-[#121c2d] rounded-lg p-3 space-y-1.5">
                <div className="flex items-center gap-2.5">
                  {c.selection.market === 'player' && <PlayerPhoto playerId={c.selection.playerId} name={c.selection.playerName} />}
                  <div className="min-w-0">
                    <p className="font-bold text-white text-sm">{c.label}</p>
                    <p className="text-xs text-slate-400">{c.team}</p>
                  </div>
                </div>
                <CandidateFacts candidate={c} />
                <p className="text-xs text-slate-200">{c.reason}</p>
                {c.risk && <p className="text-xs text-amber-200">En contra: {c.risk}</p>}
                <SavePick match={match} selection={c.selection} tally={c} odd={c.odd} source={isAi ? 'ia' : 'manual'} store={store} />
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="text-[11px] text-slate-400">
        Sobre los últimos 10 partidos de cada equipo. Que algo se haya cumplido antes no garantiza que se repita.
      </p>
    </section>
  );
};
