// The app's own picks, saved before each match and marked with the published result.
import type { SavedPick } from '../types/football';

export type HistoryKind = 'value' | 'likely';
export type HistorySport = 'football' | 'nba';

/** The last price seen in the hour before the match. line: null in yes or no markets. */
export interface ClosingPrice {
  line: number | null;
  odd: number;
}

export interface HistoryPick {
  matchId: string;
  kind: HistoryKind;
  sport: HistorySport;
  leagueSlug: string;
  league: string;
  homeName: string;
  awayName: string;
  dateKey: string;
  /** Kickoff, in milliseconds. */
  startsAt: number;
  savedAt: number;
  selection: SavedPick['selection'];
  label: string;
  odd: number;
  /** Estimated chance when it was saved, 0 to 1. */
  estimate: number;
  /** false or missing: saved with the first formula, which estimated 8 to 10 points too much. */
  isCorrected?: boolean;
  close?: ClosingPrice;
  status: SavedPick['status'];
}

/** How the saved price compares with the closing one: a line that got harder or an odd that went down is a good price. */
export function againstClose(p: Pick<HistoryPick, 'selection' | 'odd' | 'close'>): 'better' | 'same' | 'worse' | null {
  if (!p.close) return null;
  const s = p.selection;
  const line = 'line' in s ? s.line : null;
  if (line !== null && p.close.line !== null && p.close.line !== line) {
    return p.close.line > line === !('side' in s && s.side === 'under') ? 'better' : 'worse';
  }
  return p.odd === p.close.odd ? 'same' : p.odd > p.close.odd ? 'better' : 'worse';
}

export interface HistorySummary {
  won: number;
  decided: number;
  voided: number;
  pending: number;
  /** Average chance the app gave to the decided picks, 0 to 1. null without decided picks, like the next two. */
  expected: number | null;
  /** Average share of wins their odds needed, 0 to 1. */
  needed: number | null;
  /** Finished picks by how their price compares with the closing one. */
  close: { better: number; same: number; worse: number };
  /** Units won or lost staking one on each decided pick. */
  profit: number | null;
}

export const RESULT_GROUPS: { id: string; label: string; statuses: HistoryPick['status'][] }[] = [
  { id: 'won', label: 'Ganados', statuses: ['WON'] },
  { id: 'lost', label: 'Perdidos/Anulados', statuses: ['LOST', 'VOID'] },
  { id: 'pending', label: 'Pendientes', statuses: ['PENDING'] },
];

export type HistoryFilter = HistorySport | 'all';
export interface HistoryAnswer {
  /** false when there is no database, so the history is lost when the server restarts. */
  isKept: boolean;
  /** First day with a pick. */
  since: string | null;
  summaries: Record<HistoryKind, Record<HistoryFilter, HistorySummary>>;
  /** The latest ones of each kind, sport and group. */
  picks: HistoryPick[];
  /** There are results left to check: ask again. */
  isPartial: boolean;
}

export function summarizeHistory(picks: HistoryPick[]): HistorySummary {
  const decided = picks.filter((p) => p.status === 'WON' || p.status === 'LOST');
  const closeCount = (result: string) => picks.filter((p) => p.status !== 'PENDING' && againstClose(p) === result).length;
  const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
  return {
    won: decided.filter((p) => p.status === 'WON').length,
    decided: decided.length,
    voided: picks.filter((p) => p.status === 'VOID').length,
    pending: picks.filter((p) => p.status === 'PENDING').length,
    expected: mean(decided.map((p) => p.estimate)),
    close: { better: closeCount('better'), same: closeCount('same'), worse: closeCount('worse') },
    needed: mean(decided.map((p) => 1 / p.odd)),
    profit: decided.length ? decided.reduce((sum, p) => sum + (p.status === 'WON' ? p.odd - 1 : -1), 0) : null,
  };
}
