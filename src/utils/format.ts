import { CornerLine, MatchOdds } from '../types/football';

/** Shown whenever the source did not publish a value. */
export const NOT_AVAILABLE = 'No disponible';

export const formatOdd = (odd: number | null | undefined): string =>
  typeof odd === 'number' && odd > 1 ? odd.toFixed(2) : NOT_AVAILABLE;

/** 0 is a real value; only null / undefined are missing. */
export const formatStat = (value: number | null | undefined, suffix = ''): string =>
  value === null || value === undefined ? NOT_AVAILABLE : `${value}${suffix}`;

/**
 * 1X2 probabilities implied by the bookmaker's odds, with its margin removed.
 * This is the market's opinion, not a prediction by this app.
 */
export function impliedProbabilities(
  odds: MatchOdds | undefined
): { home: number; draw: number; away: number } | null {
  if (!odds?.home || !odds.draw || !odds.away) return null;
  const inv = [1 / odds.home, 1 / odds.draw, 1 / odds.away];
  const total = inv[0] + inv[1] + inv[2];
  const [home, draw, away] = inv.map((p) => Math.round((p / total) * 100));
  return { home, draw, away };
}

export const oddsSource = (odds: MatchOdds | undefined): string =>
  odds?.hasRealOdds ? `Cuotas: ${odds.provider || 'casa no indicada'} (vía ESPN)` : `Cuotas: ${NOT_AVAILABLE}`;

/** The line whose two prices are closest: the one the bookmaker treats as its main line. */
export const mainCornerLine = (lines: CornerLine[] | undefined): CornerLine | undefined =>
  lines && lines.length > 0
    ? [...lines].sort((a, b) => Math.abs(a.over - a.under) - Math.abs(b.over - b.under))[0]
    : undefined;
