import type { NbaSelection } from './nba';

// Rule for this file: null / undefined means the source did not publish the value.
// The UI shows "No disponible" for it. Never fill it with an estimate.
export type StatPair = [number | null, number | null];

export interface TeamStats {
  form: ('W' | 'D' | 'L')[]; // most recent first
  xG?: number;
  xGA?: number;
  possession?: number;
  shotsOnTarget?: number;
  cornersAvg?: number;
  cleanSheets?: number;
  goalsScoredAvg?: number;
  goalsConcededAvg?: number;
  tacticalStyle?: string;
}

export interface DetailedMatchStats {
  shotsTotal: StatPair;
  shotsOnTarget: StatPair;
  shotsOffTarget: StatPair;
  blockedShots: StatPair;
  possession: StatPair; // percentage
  passesTotal: StatPair;
  passesCompleted: StatPair;
  passAccuracy: StatPair; // percentage
  fouls: StatPair;
  yellowCards: StatPair;
  redCards: StatPair;
  offsides: StatPair;
  corners: StatPair;
  saves: StatPair;
  xg: StatPair;
}

export interface RefereeInfo {
  name: string;
  country: string | null;
  matchesCount: number | null;
  yellowAvg: number | null;
  redTotal: number | null;
  foulsAvg: number | null;
  penaltiesAvg: number | null;
  trendDescription: string | null;
}

export interface DataIntegrity {
  status: 'VERIFIED' | 'WARNING';
  source: string;
  lastSync: string;
  discrepancyNote?: string;
}

export interface BookmakerOddDetail {
  bookmaker: 'Betano' | 'BetPlay';
  home: number;
  draw: number;
  away: number;
  over25: number;
  under25: number;
  bttsYes: number;
  bttsNo: number;
  cornersOver85?: number;
  cornersOver95?: number;
}

export interface MatchOdds {
  home: number | null;
  draw: number | null;
  away: number | null;
  over25: number | null; // only when the published goal line is exactly 2.5
  under25: number | null;
  bttsYes: number | null;
  bttsNo: number | null;
  cornersOver85?: number | null;
  cornersOver95?: number | null;
  corners?: CornerLine[];
  totalLine?: number | null; // goal line actually published by the bookmaker
  totalOver?: number | null;
  totalUnder?: number | null;
  provider?: string | null;
  hasRealOdds?: boolean;
  betano?: BookmakerOddDetail;
  betplay?: BookmakerOddDetail;
  homeMove?: 'up' | 'down' | 'stable';
  awayMove?: 'up' | 'down' | 'stable';
  bookmakers?: {
    name: string;
    home: number;
    draw: number;
    away: number;
    over25: number;
  }[];
}

export interface ModelProbabilities {
  homeWin: number;
  draw: number;
  awayWin: number;
  over15: number;
  over25: number;
  under25: number;
  btts: number;
  confidenceScore: number;
  predictedScore: {
    home: number;
    away: number;
  };
  scoreMatrix: {
    score: string;
    prob: number;
  }[];
}

export interface ValueBet {
  isDetected: boolean;
  market: string;
  selection: string;
  bookmakerOdd: number;
  fairOdd: number;
  expectedValue: number;
  edgeDescription: string;
  recommendedStakePct: number;
}

export interface Match {
  id: string;
  league: string;
  leagueCode: string;
  leagueSlug?: string;
  round: string;
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'SUSPENDED';
  minute?: number;
  homeScore?: number | null;
  awayScore?: number | null;
  /** What the list shows: the hour, the minute being played or "Finalizado". */
  kickoffTime: string;
  /** Always the hour of kickoff, in Colombia. */
  startTime?: string;
  dateKey: string;
  dateFormatted: string;
  stadium: string | null;
  refereeInfo?: RefereeInfo;
  dataIntegrity?: DataIntegrity;
  
  homeTeam: {
    id?: string;
    name: string;
    shortName: string;
    logo: string;
    color?: string | null;
    altColor?: string | null;
    rank?: number;
    stats: TeamStats;
  };
  
  awayTeam: {
    id?: string;
    name: string;
    shortName: string;
    logo: string;
    color?: string | null;
    altColor?: string | null;
    rank?: number;
    stats: TeamStats;
  };

  odds: MatchOdds;
  probabilities?: ModelProbabilities;
  valueBet?: ValueBet;
  detailedStats?: DetailedMatchStats;
  
  tacticalPreview?: string;
  keyAbsences?: {
    home: string[];
    away: string[];
  };
  h2h?: {
    date: string;
    home: string;
    away: string;
    score: string;
    winner: 'home' | 'away' | 'draw';
  }[];
  events?: Array<{
    type: string;
    minute: string;
    text: string;
    team?: 'home' | 'away';
    player?: string;
    assist?: string;
    subIn?: string;
    subOut?: string;
  }>;
  rosters?: {
    formationHome?: string;
    formationAway?: string;
    coachHome?: string;
    coachAway?: string;
    home: Array<{ name: string; position: string; jersey: string; isCaptain?: boolean }>;
    away: Array<{ name: string; position: string; jersey: string; isCaptain?: boolean }>;
    benchHome?: Array<{ name: string; position: string; jersey: string }>;
    benchAway?: Array<{ name: string; position: string; jersey: string }>;
  };
}

export interface PlayerProfile {
  id: string;
  name: string;
  team: string;
  league: string;
  position: string;
  number: number;
  photoUrl: string;
  matchesPlayed: number;
  goals: number;
  assists: number;
  goalsPer90: number;
  shotsPer90: number;
  shotsOnTargetPer90: number;
  foulsDrawnPer90: number;
  foulsCommittedPer90: number;
  yellowCards: number;
  redCards: number;
  offsidesPer90: number;
  passAccuracy: number;
  propsRadarTrend: string;
}

export interface BetSelection {
  id: string;
  matchId: string;
  matchTitle: string;
  league: string;
  marketName: string;
  selectionName: string;
  odd: number;
  modelProb: number;
  hasValue: boolean;
  expectedValue?: number;
}

export interface PlacedBet {
  id: string;
  date: string;
  type: 'SIMPLE' | 'PARLAY';
  selections: BetSelection[];
  totalOdds: number;
  stake: number;
  potentialPayout: number;
  status: 'PENDING' | 'WON' | 'LOST';
  simulatedScore?: string;
}

export interface FilterState {
  league: string;
  statusFilter: 'ALL' | 'LIVE' | 'SCHEDULED' | 'FINISHED';
  onlyValueBets: boolean;
  onlyHighConfidence: boolean;
  selectedDate: string; // e.g. '19 Oct'
  searchQuery: string;
}

// --- Verified match dossier (server/dossierService.ts) ---
// Values that the sources did not publish are null, never estimated.

export type ValidationStatus = 'VERIFICADO' | 'VERIFICADO PARCIALMENTE' | 'NO DISPONIBLE';

export interface SourceMeta {
  source: string;
  resourceId?: string;
  fetchedAt: string;
  dataDate?: string;
  status: ValidationStatus;
  note?: string;
}

export interface VerifiedRefereeInfo {
  name: string;
  country?: string;
  league?: string;
  state: 'VERIFIED' | 'PENDING_DESIGNATION' | 'NOT_ACCESSIBLE';
  matchesCount: number | null;
  yellowAvg: number | null;
  redTotal: number | null;
  foulsAvg: number | null;
  penaltiesAvg: number | null;
  trendDescription: string;
  sourceMeta: SourceMeta;
}

export interface VerifiedHistoricalMatch {
  eventId: string;
  date: string;
  dateFormatted: string;
  competition: string;
  season: string;
  isOfficial: boolean;
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  outcomeForTeam?: 'W' | 'D' | 'L';
  source: string;
}

export interface SampleAggregateMetrics {
  sampleSize: number;
  wins: number;
  draws: number;
  losses: number;
  goalsForAvg: number | null;
  goalsAgainstAvg: number | null;
  over25Count: number;
  bttsCount: number;
  cleanSheets: number;
}

export interface VerifiedAbsenceItem {
  playerName: string;
  type: 'injury' | 'suspension' | 'internationalDuty' | 'doubtful' | 'other';
  reasonLabel: string;
  expectedReturn?: string;
  source: string;
}

export interface VerifiedTeamSummary {
  teamId: string;
  teamName: string;
  standings: {
    rank: number;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    points: number;
    groupName?: string;
    sourceMeta: SourceMeta;
  } | null;
  last5Overall: VerifiedHistoricalMatch[];
  last5Home: VerifiedHistoricalMatch[];
  last5Away: VerifiedHistoricalMatch[];
  restDays: number | null;
  overallMetrics: SampleAggregateMetrics;
  splitMetrics: SampleAggregateMetrics & { split: 'home' | 'away' };
  absences: {
    status: ValidationStatus;
    note: string;
    items: VerifiedAbsenceItem[];
    sourceMeta: SourceMeta;
  };
  sourceMeta: SourceMeta;
}

// Partial: FotMob may supply xG when ESPN supplied no other stats.
export type VerifiedMatchStats = Partial<DetailedMatchStats> & { source?: string };

export type VerifiedRecommendedPick =
  | { available: false; abstainReason: string }
  | {
      available: true;
      market: string;
      marketCategory: string;
      selection: string;
      bookmakerOdd: number;
      fairOdd: number;
      expectedValue: number;
      impliedProb: number;
      rationale: string;
      contextTag: string;
      confidenceLabel: string;
    };

export interface VerifiedMatchDossier {
  identity: {
    eventId: string;
    leagueSlug: string;
    leagueName: string;
    leagueCode: string;
    season: string;
    kickoffUtc: string;
    kickoffCot: string;
    homeTeamId: string;
    homeTeamName: string;
    awayTeamId: string;
    awayTeamName: string;
    venue?: string;
    status: Match['status'];
    verified: boolean;
    fotmobMatchId?: string;
    sourceMeta: SourceMeta;
  };
  referee: VerifiedRefereeInfo;
  home: VerifiedTeamSummary;
  away: VerifiedTeamSummary;
  h2h: {
    status: ValidationStatus;
    note: string;
    matches: VerifiedHistoricalMatch[];
    officialCount: number;
    friendlyCount: number;
    sourceMeta: SourceMeta;
  };
  officialMatchStats: {
    status: ValidationStatus;
    sourceMeta: SourceMeta;
    stats: VerifiedMatchStats | null;
    hasXg: boolean;
    events: NonNullable<Match['events']>;
    rosters?: NonNullable<Match['rosters']> & { confirmed?: boolean };
    lineupConfirmed: boolean;
  };
  modelEstimates: {
    isOfficial: false;
    disclaimer: string;
    sampleAdequate: boolean;
    sampleNote: string;
    homeWinProb: number | null;
    drawProb: number | null;
    awayWinProb: number | null;
    over25Prob: number | null;
    bttsProb: number | null;
    expectedGoalsHome: number | null;
    expectedGoalsAway: number | null;
    recommendedPick: VerifiedRecommendedPick;
  };
}

// --- Extra bookmaker markets (server/marketsService.ts) ---
export interface PlayerOdd {
  name: string;
  odd: number;
}

export interface CornerLine {
  line: number;
  over: number;
  under: number;
}

export interface BasicMarkets {
  btts: { yes: number; no: number } | null;
  corners: CornerLine[];
}

export interface MatchMarkets extends BasicMarkets {
  provider: string;
  lastUpdated: string | null;
  doubleChance: { homeOrDraw: number; awayOrDraw: number; homeOrAway: number } | null;
  scorers: PlayerOdd[];
  cards: PlayerOdd[];
}

export interface StandingsRow {
  team: string;
  rank: number | null;
  played: number | null;
  wins: number | null;
  draws: number | null;
  losses: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  points: number | null;
}

export interface StandingsGroup {
  name: string;
  rows: StandingsRow[];
}

// --- Match history and trends (server/historyService.ts, src/utils/trends.ts) ---
export type TeamMetric = 'goals' | 'shots' | 'shotsOnTarget' | 'corners' | 'cards' | 'fouls';
export type PlayerMetric = 'shots' | 'shotsOnTarget' | 'goals' | 'assists' | 'cards' | 'fouls' | 'foulsSuffered';
export type TeamCounts = Record<TeamMetric, number | null>;

export interface PlayerGame {
  id: string;
  name: string;
  starter: boolean;
  stats: Record<PlayerMetric, number | null>;
}

export interface RecordTeam {
  id: string;
  name: string;
  shortName: string;
  stats: TeamCounts;
  players: PlayerGame[]; // only those who played
}

/** A finished match, reduced to what the charts and the picks need. */
export interface MatchRecord {
  id: string;
  date: string;
  leagueSlug: string;
  /** Extra time or penalties: the numbers do not match what bookmakers settle at 90 minutes. */
  beyond90: boolean;
  referee: string | null;
  home: RecordTeam;
  away: RecordTeam;
}

/** The same match seen from one of its teams. */
export interface HistoryGame {
  id: string;
  date: string;
  leagueSlug: string;
  opponentId: string;
  opponent: string;
  opponentShort: string;
  isHome: boolean;
  own: TeamCounts;
  against: TeamCounts;
  players: PlayerGame[];
  /** Older than the recent matches; only here for the head to head filter. */
  h2hOnly: boolean;
}

export type TrendScope = 'match' | 'home' | 'away';

export interface PlayerLineOdd {
  playerId: string;
  metric: PlayerMetric;
  line: number;
  odd: number;
}

export interface TrendOdds {
  btts: { yes: number; no: number } | null;
  goals: Record<TrendScope, CornerLine[]>;
  corners: Record<TrendScope, CornerLine[]>;
  players: PlayerLineOdd[];
}

export interface MatchTrends {
  home: HistoryGame[];
  away: HistoryGame[];
  odds: TrendOdds | null;
}

export type PickSelection =
  | { kind: 'total'; metric: TeamMetric; scope: TrendScope; side: 'over' | 'under'; line: number }
  | { kind: 'btts'; side: 'yes' | 'no' }
  | { kind: 'player'; metric: PlayerMetric; playerId: string; playerName: string; line: number };

export interface TrendCandidate {
  id: string;
  selection: PickSelection;
  label: string;
  hits: number;
  games: number;
  parts: { label: string; hits: number; games: number; /** Newest first. */ values?: number[] }[];
  average: number;
  odd: number | null;
  /** Odd of the other side, null when it is not published. */
  otherOdd?: number | null;
  /** How far the record is above what the odd needs, pulled towards the odd because samples are small. */
  score: number | null;
}

/** The case for a pick, in sentences counted from published data. */
export interface PickArgument {
  intro: string;
  /** Newest first. isHit is null when the figure equals the line. */
  latest: { title: string; games: { rival: string; value: string; isHit: boolean | null }[] }[];
  reasons: string[];
  against: string[];
  closing: string;
}

/** A market of the day with its estimated chance (0 to 1) and expected profit per unit staked. */
export type DayPick = TrendCandidate & { matchId: string; estimate: number; ev: number; argument?: PickArgument };

export interface DayPicks {
  /** One per match, best expected value first. */
  value: DayPick[];
  /** One per match, most likely first. */
  likely: DayPick[];
  reviewed: number;
  upcoming: number;
  /** There are matches left to review: ask again. */
  isPartial?: boolean;
}

export interface AiPick {
  candidate: TrendCandidate;
  reason: string;
  risk: string;
}

export interface MatchPicksResponse {
  picks: AiPick[];
  isGeneratedByAI: boolean;
  warning?: string;
}

export type PickStatus = 'PENDING' | 'WON' | 'LOST' | 'VOID';

export interface SavedPick {
  id: string;
  matchId: string;
  leagueSlug: string;
  homeName: string;
  awayName: string;
  dateKey: string;
  kickoffTime: string;
  selection: PickSelection | NbaSelection;
  label: string;
  hits: number;
  games: number;
  odd: number | null;
  stake: number | null;
  source: 'manual' | 'ia';
  status: PickStatus;
  note?: string;
}

export interface RefereeStats {
  name: string;
  matches: number;
  yellowAvg: number | null;
  foulsAvg: number | null;
}

export interface LeagueReferees {
  matches: number;
  from: string | null;
  to: string | null;
  yellowAvg: number | null;
  foulsAvg: number | null;
  referees: RefereeStats[];
  /** Dates of the matches behind the referee table; ESPN does not name the referee in all of them. */
  refereesFrom: string | null;
  refereesTo: string | null;
}
