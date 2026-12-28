import React, { useEffect, useRef, useState } from 'react';
import { NOT_AVAILABLE } from '../utils/format';

export interface ChartBar {
  game: { id: string; date: string; isHome: boolean; opponentId: string; opponent: string; opponentLogo?: string };
  value: number | null;
  /** Extra detail under the date, such as the minutes played. */
  note?: string;
}

const shortName = (name: string) => name.replace(/^(AFC|FC|CF|CD|SC) | (AFC|FC|CF|SC)$/g, '');
/** Palabras que no caben bajo la barra con la letra normal. */
const hasLongWord = (name: string) => name.split(/[\s-]/).some((w) => w.length > 10);

const OVER = '#3987e5';
const UNDER = '#62748e';
const PLOT_HEIGHT = 190;

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

const Crest: React.FC<{ src: string }> = ({ src }) => {
  const [hasFailed, setHasFailed] = useState<boolean>(false);
  return (
    // Light disc: several crests are dark and would vanish on this background
    <span className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
      {hasFailed ? (
        <span className="text-xs text-slate-700">?</span>
      ) : (
        <img
          src={src}
          alt=""
          className="w-6 h-6 object-contain"
          onError={() => setHasFailed(true)}
        />
      )}
    </span>
  );
};

/** One value per match, oldest on the left, against a betting line. The rival is named under each bar. */
export const TrendChart: React.FC<{ bars: ChartBar[]; line: number; valueLabel: string }> = ({
  bars: newestFirst,
  line,
  valueLabel,
}) => {
  const scroller = useRef<HTMLDivElement>(null);
  const bars = [...newestFirst].reverse();
  const max = Math.max(line, ...bars.map((b) => b.value ?? 0)) * 1.12 || 1;
  const height = (v: number) => Math.round((v / max) * PLOT_HEIGHT);
  const firstId = newestFirst[0]?.game.id;

  // The latest match is the one that matters most, so it is in view from the start
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [firstId, bars.length]);

  return (
    <figure className="min-w-0">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 mb-2">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs" style={{ background: OVER }} /> Supera {line}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs" style={{ background: UNDER }} /> No la supera
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-[1.5px] border-dashed border-slate-300" /> Línea {line}
        </span>
      </figcaption>
      <div ref={scroller} className="overflow-x-auto pb-2">
        <div className="relative flex" style={{ minWidth: bars.length * 72 }}>
          <div
            className="absolute left-0 right-0 border-t-[1.5px] border-dashed border-slate-300 pointer-events-none transition-[top] duration-300"
            style={{ top: PLOT_HEIGHT + 22 - height(line) }}
          />
          {bars.map(({ game, value, note }) => (
            <div
              key={game.id}
              className="flex-1 min-w-0 flex flex-col items-center"
              title={`${shortDate(game.date)}, ${game.isHome ? 'en casa' : 'fuera'} vs ${game.opponent}: ${
                value === null ? NOT_AVAILABLE.toLowerCase() : `${value} ${valueLabel}`
              }`}
            >
              <div
                className="w-full flex flex-col items-center justify-end border-b border-slate-600"
                style={{ height: PLOT_HEIGHT + 22 }}
              >
                <span
                  className={`relative z-1 px-1 mb-0.5 bg-[#121c2d] text-sm leading-tight ${
                    value !== null && value > line ? 'font-bold text-white' : 'text-slate-300'
                  }`}
                >
                  {value ?? '–'}
                </span>
                {value !== null && value > 0 && (
                  <span
                    className="bar-grow w-7 rounded-t transition-[height,background-color] duration-300"
                    style={{ height: height(value), background: value > line ? OVER : UNDER }}
                  />
                )}
              </div>
              <div className="w-full px-0.5 pt-2 flex flex-col items-center gap-1 text-center">
                <Crest src={game.opponentLogo || `https://a.espncdn.com/i/teamlogos/soccer/500/${game.opponentId}.png`} />
                <span
                  className={`${hasLongWord(game.opponent) ? 'text-[10px]' : 'text-xs'} font-semibold text-slate-100 leading-tight line-clamp-2 break-words w-full`}
                >
                  {shortName(game.opponent)}
                </span>
                <span className="text-[11px] text-slate-400 leading-tight">
                  {game.isHome ? 'En casa' : 'Fuera'}
                  <br />
                  {shortDate(game.date)}
                  {note && (
                    <>
                      <br />
                      {note}
                    </>
                  )}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
};
