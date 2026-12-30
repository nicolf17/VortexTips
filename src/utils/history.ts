// The app's own picks, saved before each match and marked with the published result.
import type { SavedPick } from '../types/football';

export type HistoryKind = 'value' | 'likely';
export type HistorySport = 'football' | 'nba';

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
  status: SavedPick['status'];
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
  /** Units won or lost staking one on each decided pick. */
  profit: number | null;
}

export const HISTORY_GROUPS: { id: string; label: string; statuses: HistoryPick['status'][] }[] = [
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
  const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
  return {
    won: decided.filter((p) => p.status === 'WON').length,
    decided: decided.length,
    voided: picks.filter((p) => p.status === 'VOID').length,
    pending: picks.filter((p) => p.status === 'PENDING').length,
    expected: mean(decided.map((p) => p.estimate)),
    needed: mean(decided.map((p) => 1 / p.odd)),
    profit: decided.length ? decided.reduce((sum, p) => sum + (p.status === 'WON' ? p.odd - 1 : -1), 0) : null,
  };
}
