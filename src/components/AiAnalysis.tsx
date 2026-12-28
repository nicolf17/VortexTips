import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Match } from '../types/football';
import { requestMatchAnalysis } from '../services/api';

const inline = (text: string) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
    i % 2 ? <strong key={i} className="text-white">{part}</strong> : part
  );

/** Renders the small markdown subset the model uses: headings, bullets and bold. */
const SimpleMarkdown: React.FC<{ text: string }> = ({ text }) => (
  <div className="space-y-2 text-sm text-slate-300 leading-relaxed">
    {text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !/^-{3,}$/.test(line))
      .map((line, i) => {
        const heading = line.match(/^#{1,6}\s+(.*)/);
        if (heading) return <h5 key={i} className="font-bold text-white pt-1">{inline(heading[1])}</h5>;
        const bullet = line.match(/^[-*•]\s+(.*)/);
        if (bullet) return <p key={i} className="pl-4 relative before:content-['•'] before:absolute before:left-1 before:text-sky-400">{inline(bullet[1])}</p>;
        return <p key={i}>{inline(line)}</p>;
      })}
  </div>
);

export const AiAnalysis: React.FC<{ match: Match; isMatchLoading: boolean }> = ({ match, isMatchLoading }) => {
  const [text, setText] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const analyze = async () => {
    setIsLoading(true);
    setError('');
    try {
      const result = await requestMatchAnalysis(match);
      if (result.isGeneratedByAI) setText(result.analysis);
      else setError(result.warning || 'El análisis con IA no está disponible en este momento.');
    } catch {
      setError('No se pudo conectar con el servidor de análisis.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="bg-[#182337] rounded-xl p-4 border border-sky-500/40 space-y-3" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="font-bold text-white text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400" />
          Análisis con IA
        </h4>
        {!text && (
          <button
            type="button"
            onClick={analyze}
            disabled={isLoading || isMatchLoading}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-60 disabled:cursor-wait text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
          >
            {isLoading ? 'Analizando...' : error ? 'Reintentar' : 'Analizar partido'}
          </button>
        )}
      </div>
      {error && <p className="text-xs text-amber-200">{error}</p>}
      {text ? (
        <>
          <SimpleMarkdown text={text} />
          <p className="text-[11px] text-slate-400">
            Generado por IA con los datos publicados del partido. Puede equivocarse y no garantiza resultados.
          </p>
        </>
      ) : (
        !error && (
          <p className="text-xs text-slate-400">
            Resume la forma, los enfrentamientos anteriores y las cuotas de este partido.
          </p>
        )
      )}
    </section>
  );
};
