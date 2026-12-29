import React, { useEffect, useRef, useState } from 'react';
import { neededPercent, percent, Tally } from '../utils/trends';

/** Share of times it came in, against the mark of what the odd needs. */
export const HitBar: React.FC<{ tally: Tally; odd: number | null }> = ({ tally, odd }) => {
  const hit = percent(tally);
  if (hit === null) return null;
  const needed = odd ? neededPercent(odd) : null;
  const isAbove = needed !== null && hit > needed;
  return (
    <div
      role="img"
      aria-label={needed === null ? `Se cumplió el ${hit}%` : `Se cumplió el ${hit}%, ${isAbove ? 'por encima' : 'por debajo'} del ${needed}% que pide la cuota`}
      className="relative h-2 my-1.5 rounded-full bg-slate-700/70"
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${needed === null ? 'bg-sky-500' : isAbove ? 'bg-emerald-500' : 'bg-amber-500'}`}
        style={{ width: `${hit}%` }}
      />
      {needed !== null && <span className="absolute -top-1 -bottom-1 w-0.5 -ml-px bg-white rounded-full ring-2 ring-[#121c2d]" style={{ left: `${needed}%` }} />}
    </div>
  );
};

/** A score that lights up for a moment when it changes, never on the first load. */
export const LiveScore: React.FC<{ value: number | null | undefined; className?: string }> = ({ value, className = '' }) => {
  const previous = useRef(value);
  const [changes, setChanges] = useState<number>(0);
  useEffect(() => {
    if (previous.current !== value && typeof previous.current === 'number' && typeof value === 'number') setChanges((n) => n + 1);
    previous.current = value;
  }, [value]);
  return (
    <span key={changes} className={`${className} ${changes > 0 ? 'score-flash' : ''}`}>
      {value ?? 0}
    </span>
  );
};

/** Both teams' colours, half and half. */
export const ColorBand: React.FC<{ colors: [string, string] }> = ({ colors }) => (
  <div aria-hidden="true" className="flex h-1.5">
    {colors.map((c, i) => <span key={i} className="flex-1" style={{ background: c }} />)}
  </div>
);

/** ESPN's crests are 500 px wide; its image service sends them at the size they are shown. */
const smallLogo = (src: string, px: number) =>
  src.replace(/^https:\/\/a\.espncdn\.com(\/i\/teamlogos\/.+)$/, `https://a.espncdn.com/combiner/i?img=$1&w=${px}&h=${px}`);

/** A team's crest, `px` wide for the sharpest screens. If the small copy fails it tries the original, and then shows `fallback`. */
export const Logo: React.FC<{ src?: string; px: number; className: string; alt?: string; fallback?: React.ReactNode }> = ({ src, px, className, alt = '', fallback = null }) => {
  const [failed, setFailed] = useState<{ src?: string; times: number }>({ times: 0 });
  const times = failed.src === src ? failed.times : 0;
  const url = src && times === 0 ? smallLogo(src, px) : src;
  if (!url || times > 1) return <>{fallback}</>;
  return <img src={url} alt={alt} loading="lazy" decoding="async" className={className} onError={() => setFailed({ src, times: url === src ? 2 : times + 1 })} />;
};

export const TeamCrest: React.FC<{ src: string; color: string; fallback: string; className?: string }> = ({ src, color, fallback, className = 'w-14 h-14' }) => {
  return (
    // Light tile: several crests are dark and would vanish on this background
    <span
      className={`${className} rounded-2xl bg-slate-200 flex items-center justify-center shrink-0 overflow-hidden text-sm font-bold text-slate-800 border-b-4`}
      style={{ borderColor: color }}
    >
      <Logo src={src} px={160} className="w-full h-full object-contain p-1.5" fallback={fallback} />
    </span>
  );
};

export const PlayerPhoto: React.FC<{ playerId: string; name: string; className?: string }> = ({ playerId, name, className = 'w-10 h-10' }) => {
  const [hasFailed, setHasFailed] = useState<boolean>(false);
  return (
    <span className={`${className} rounded-full bg-slate-700 flex items-end justify-center shrink-0 overflow-hidden text-xs font-bold text-slate-200`}>
      {hasFailed ? (
        <span className="self-center">{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
      ) : (
        <img
          src={`https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/${playerId}.png&w=130&h=95`}
          alt="" loading="lazy" className="w-full h-full object-cover object-top" onError={() => setHasFailed(true)}
        />
      )}
    </span>
  );
};

/** Latest results of a team in a market, oldest on the left. Blue when it came in. */
export const MiniBars: React.FC<{ label: string; values: number[]; line: number; side: 'over' | 'under'; isYesNo?: boolean; className?: string }> = ({
  label, values, line, side, isYesNo, className = 'h-20',
}) => {
  const max = Math.max(line, ...values, 1) * 1.05;
  const isHit = (v: number) => (side === 'over' ? v > line : v < line);
  const hits = values.filter(isHit).length;
  // A yes / no market has no amount to draw: full when it came in, a stub when it did not
  const height = (v: number) => (isYesNo ? (isHit(v) ? 100 : 20) : Math.max(4, (v / max) * 100));
  return (
    <div className="min-w-0 flex-1">
      <div role="img" aria-label={`${label}: se cumplió en ${hits} de ${values.length}`} className={`relative flex items-end gap-1 ${className} border-b border-slate-600`}>
        {[...values].reverse().map((v, i) => (
          <span
            key={i}
            className="bar-grow flex-1 max-w-10 rounded-t"
            style={{ height: `${height(v)}%`, background: isHit(v) ? '#3987e5' : '#62748e' }}
          />
        ))}
        {!isYesNo && <span className="absolute inset-x-0 border-t border-dashed border-slate-300" style={{ bottom: `${(line / max) * 100}%` }} />}
      </div>
      <p className="text-xs text-slate-300 mt-1.5 truncate">{label}: <strong className="text-white">{hits} de {values.length}</strong></p>
    </div>
  );
};
