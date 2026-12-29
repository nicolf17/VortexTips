export interface LivePlayer {
  id: string;
  name: string;
  shortName: string;
  jersey: string;
  position: string;
  starter: boolean;
  /** bench: has not played yet. off: was replaced (football only). */
  state: 'bench' | 'playing' | 'off';
  /** On the pitch or the court right now. Always false when the match is not being played. */
  isOnField: boolean;
  /** Minute of the substitution, "72'". */
  subMinute: string | null;
  stats: Record<string, number | null>;
}

export interface LiveTeam {
  id: string;
  name: string;
  formation: string | null;
  score: number | null;
  stats: Record<string, number | null>;
  players: LivePlayer[];
}

/** A match with its players as ESPN publishes them right now. */
export interface LiveMatch {
  id: string;
  leagueSlug: string;
  startsAt: string;
  state: 'pre' | 'in' | 'post';
  /** false when it is "post" without having been played: postponed, suspended. */
  isCompleted: boolean;
  clock: string;
  period: number;
  /** Extra time or penalties, which the usual football markets do not count. */
  beyond90: boolean;
  /** Both teams have their starters published. */
  hasLineup: boolean;
  home: LiveTeam;
  away: LiveTeam;
}
