import type { BetanoPrice, PickArgument, TrendCandidate } from './football';

export type NbaBase = 'points' | 'rebounds' | 'assists' | 'threes' | 'steals' | 'blocks' | 'turnovers' | 'shotsTried' | 'threesTried' | 'freeThrowsTried';
/** Combined markets: points + rebounds + assists, and so on. */
export type NbaMetric = NbaBase | 'pra' | 'pr' | 'pa' | 'ra' | 'sb';
export type NbaCounts = Record<NbaBase, number | null>;

export interface NbaPlayerGame {
  id: string;
  name: string;
  starter: boolean;
  minutes: number | null;
  stats: NbaCounts;
}

export interface NbaRecordTeam {
  id: string;
  name: string;
  stats: NbaCounts;
  players: NbaPlayerGame[];
}

/** A finished game, overtime included, as the usual markets count it. */
export interface NbaRecord {
  id: string;
  date: string;
  overtime: boolean;
  home: NbaRecordTeam;
  away: NbaRecordTeam;
}

export interface NbaHistoryGame {
  id: string;
  date: string;
  isHome: boolean;
  opponentId: string;
  opponent: string;
  opponentLogo: string;
  overtime: boolean;
  own: NbaCounts;
  against: NbaCounts;
  players: NbaPlayerGame[];
  /** Older meeting between both teams, outside the recent games. */
  h2hOnly: boolean;
}

export interface NbaTeam {
  id: string;
  name: string;
  fullName: string;
  logo: string;
  color: string | null;
  altColor: string | null;
  score: number | null;
  /** Season record, "23-8". */
  record: string | null;
  /** Record at home for the home team, away for the visitor. */
  venueRecord: string | null;
}

export interface NbaGameOdds {
  provider: string | null;
  home: number | null;
  away: number | null;
  total: { line: number; over: number; under: number } | null;
  /** Line of the home team: -10.5 means it gives 10.5 points. */
  spread: { line: number; home: number; away: number } | null;
}

export interface NbaGame {
  id: string;
  startsAt: string;
  dateKey: string;
  kickoffTime: string;
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'POSTPONED';
  detail: string;
  venue: string | null;
  home: NbaTeam;
  away: NbaTeam;
  odds: NbaGameOdds;
}

export interface NbaPlayerLine {
  playerId: string;
  metric: NbaMetric;
  line: number;
  over: number;
  /** null in the "N or more" markets, which only have one side. */
  under: number | null;
}

export interface NbaInjury {
  playerId: string;
  name: string;
  teamId: string;
  isOut: boolean;
}

export interface NbaTeamLine {
  line: number;
  over: number;
  under: number;
}

export interface NbaGameData {
  game: NbaGame;
  home: NbaHistoryGame[];
  away: NbaHistoryGame[];
  playerLines: NbaPlayerLine[];
  teamPoints: { home: NbaTeamLine[]; away: NbaTeamLine[] };
  /** null when ESPN did not answer: not the same as nobody injured. */
  injuries: NbaInjury[] | null;
  /** Chance of winning according to ESPN's own model, in %. */
  predictor: { home: number; away: number } | null;
}

export type NbaSelection =
  | { kind: 'nba'; market: 'winner'; side: 'home' | 'away' }
  | { kind: 'nba'; market: 'handicap'; side: 'home' | 'away'; line: number }
  | { kind: 'nba'; market: 'total'; metric: NbaMetric; scope: 'match' | 'home' | 'away'; side: 'over' | 'under'; line: number }
  | { kind: 'nba'; market: 'player'; metric: NbaMetric; playerId: string; playerName: string; side: 'over' | 'under'; line: number };

export type NbaCandidate = Omit<TrendCandidate, 'selection' | 'parts'> & {
  selection: NbaSelection;
  team: string;
  reason: string;
  risk: string;
};

/** A market of the day with its estimated chance and expected value. */
export type NbaDayPick = Omit<NbaCandidate, 'score' | 'average'> & {
  gameId: string;
  /** Estimated chance of coming in, 0 to 1. */
  estimate: number;
  /** Expected profit per unit staked: 0.08 is +8%. */
  ev: number;
  parts: { label: string; values: number[] }[];
  argument?: PickArgument;
  betano?: BetanoPrice;
};

export interface NbaDayPicks {
  /** One per game, best expected value first. */
  value: NbaDayPick[];
  /** One per game, most likely first. */
  likely: NbaDayPick[];
  reviewed: number;
  upcoming: number;
  /** Reviewed games whose player odds are not published yet. */
  withoutPlayerOdds?: number;
  /** There are matches left to review: ask again. */
  isPartial?: boolean;
  /** When the oldest odds in use were read; null when there are none. */
  updatedAt?: number | null;
}

export type VerdictId = 'winner' | 'handicap' | 'total';

export interface VerdictOption {
  id: 'home' | 'away' | 'over' | 'under';
  selection: NbaSelection;
  label: string;
  odd: number | null;
  hits: number;
  games: number;
}

/** A question about the game, its two answers, and the counted facts that favour one or the other. */
export interface Verdict {
  id: VerdictId;
  title: string;
  options: VerdictOption[];
  facts: { text: string; favors: VerdictOption['id'] | null }[];
  /** The answer most facts point to. */
  lean: VerdictOption['id'];
}

export interface NbaAnalysis {
  choices: Partial<Record<VerdictId, VerdictOption['id']>>;
  props: NbaCandidate[];
  isGeneratedByAI: boolean;
  warning?: string;
}
