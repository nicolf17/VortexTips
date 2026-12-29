import { espnFresh, espnJson, EspnPausedError } from './espnClient.ts';
// Football data service (source: ESPN)
const TEAM_TRANSLATIONS: Record<string, string> = {
  'bayern munich': 'Bayern de Múnich',
  'bayern munchen': 'Bayern de Múnich',
  'inter milan': 'Inter de Milán',
  'inter milano': 'Inter de Milán',
  'napoli': 'Nápoles',
  'ssc napoli': 'Nápoles',
  'atletico madrid': 'Atlético de Madrid',
  'atletico de madrid': 'Atlético de Madrid',
  'atlético madrid': 'Atlético de Madrid',
  'borussia dortmund': 'Borussia Dortmund',
  'newcastle united': 'Newcastle United',
  'wolverhampton wanderers': 'Wolverhampton Wanderers',
  'wolverhampton': 'Wolverhampton',
  'ac milan': 'AC Milan',
  'juventus': 'Juventus',
  'as roma': 'AS Roma',
  'lazio': 'Lazio',
  'real madrid': 'Real Madrid',
  'barcelona': 'Barcelona',
  'fc barcelona': 'Barcelona',
  'paris saint-germain': 'París Saint-Germain',
  'psg': 'París Saint-Germain',
  'marseille': 'Marsella',
  'lyon': 'Lyon',
  'monaco': 'Mónaco',
  'ajax': 'Ajax',
  'psv': 'PSV Eindhoven',
  'feyenoord': 'Feyenoord',
  'benfica': 'Benfica',
  'porto': 'Porto',
  'sporting cp': 'Sporting de Portugal',
  'galatasaray': 'Galatasaray',
  'fenerbahce': 'Fenerbahçe',
  'besiktas': 'Beşiktaş',
  'celtic': 'Celtic',
  'rangers': 'Rangers',
  'boca juniors': 'Boca Juniors',
  'river plate': 'River Plate',
  'flamengo': 'Flamengo',
  'palmeiras': 'Palmeiras',
  'sao paulo': 'São Paulo',
  'millonarios': 'Millonarios',
  'santa fe': 'Independiente Santa Fe',
  'junior': 'Junior de Barranquilla',
  'atletico nacional': 'Atlético Nacional',
  'america de cali': 'América de Cali',
};

const NATIONAL_TEAM_TRANSLATIONS: Record<string, string> = {
  'uzbekistan': 'Uzbekistán',
  'russia': 'Rusia',
  'lithuania': 'Lituania',
  'suriname': 'Surinam',
  'new zealand': 'Nueva Zelanda',
  'india': 'India',
  'england': 'Inglaterra',
  'belgium': 'Bélgica',
  'czechia': 'Chequia',
  'czech republic': 'Chequia',
  'türkiye': 'Turquía',
  'turkey': 'Turquía',
  'finland': 'Finlandia',
  'montenegro': 'Montenegro',
  'latvia': 'Letonia',
  'belarus': 'Bielorrusia',
  'albania': 'Albania',
  'armenia': 'Armenia',
  'cyprus': 'Chipre',
  'france': 'Francia',
  'italy': 'Italia',
  'croatia': 'Croacia',
  'san marino': 'San Marino',
  'malta': 'Malta',
  'eswatini': 'Esuatini',
  'germany': 'Alemania',
  'alemania': 'Alemania',
  'spain': 'España',
  'españa': 'España',
  'inglaterra': 'Inglaterra',
  'francia': 'Francia',
  'italia': 'Italia',
  'netherlands': 'Países Bajos',
  'holland': 'Países Bajos',
  'portugal': 'Portugal',
  'brazil': 'Brasil',
  'brasil': 'Brasil',
  'argentina': 'Argentina',
  'colombia': 'Colombia',
  'uruguay': 'Uruguay',
  'chile': 'Chile',
  'ecuador': 'Ecuador',
  'peru': 'Perú',
  'perú': 'Perú',
  'paraguay': 'Paraguay',
  'bolivia': 'Bolivia',
  'venezuela': 'Venezuela',
  'mexico': 'México',
  'méxico': 'México',
  'united states': 'Estados Unidos',
  'usa': 'Estados Unidos',
  'canada': 'Canadá',
  'ivory coast': 'Costa de Marfil',
  "côte d'ivoire": 'Costa de Marfil',
  'south korea': 'Corea del Sur',
  'korea republic': 'Corea del Sur',
  'japan': 'Japón',
  'saudi arabia': 'Arabia Saudí',
  'wales': 'Gales',
  'scotland': 'Escocia',
  'denmark': 'Dinamarca',
  'sweden': 'Suecia',
  'norway': 'Noruega',
  'switzerland': 'Suiza',
  'austria': 'Austria',
  'poland': 'Polonia',
  'ukraine': 'Ucrania',
  'greece': 'Grecia',
  'morocco': 'Marruecos',
  'senegal': 'Senegal',
  'cameroon': 'Camerún',
  'ghana': 'Ghana',
  'egypt': 'Egipto',
  'nigeria': 'Nigeria',
  'australia': 'Australia',
};

export function translateTeamName(name?: string): string {
  if (!name) return '';
  const cleaned = name.trim();
  const lower = cleaned.toLowerCase();
  if (TEAM_TRANSLATIONS[lower]) return TEAM_TRANSLATIONS[lower];
  if (NATIONAL_TEAM_TRANSLATIONS[lower]) return NATIONAL_TEAM_TRANSLATIONS[lower];
  const unaccented = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (NATIONAL_TEAM_TRANSLATIONS[unaccented]) return NATIONAL_TEAM_TRANSLATIONS[unaccented];
  if (TEAM_TRANSLATIONS[unaccented]) return TEAM_TRANSLATIONS[unaccented];
  return cleaned;
}
type StatPair = [number | null, number | null];
type FormResult = 'W' | 'D' | 'L';

export interface MatchEvent {
  type: string;
  minute: string;
  text: string;
  team?: 'home' | 'away';
  player?: string;
  assist?: string;
  subIn?: string;
  subOut?: string;
}

// null means ESPN did not publish the value. Never replace it with an estimate.
export interface RawEspnMatch {
  id: string;
  league: string;
  leagueCode: string;
  leagueSlug: string;
  round: string | null;
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'SUSPENDED';
  minute?: number;
  timeDisplay: string;
  /** Kickoff in Colombia, also once it has started. */
  startTime: string;
  dateKey: string;
  dateFormatted: string;
  stadium: string | null;
  homeTeam: RawTeam;
  awayTeam: RawTeam;
  odds: {
    home: number | null;
    draw: number | null;
    away: number | null;
    totalLine: number | null;
    totalOver: number | null;
    totalUnder: number | null;
    provider: string | null;
    hasRealOdds: boolean;
  };
  refereeName: string | null;
  detailedStats?: Record<string, StatPair>;
  events?: MatchEvent[];
  rosters?: any;
  h2h?: any[];
}

interface RawTeam {
  id: string;
  name: string;
  shortName: string;
  logo: string;
  color?: string | null;
  altColor?: string | null;
  score: number | null;
  record?: string;
  form: FormResult[];
}

function parseForm(form: unknown): FormResult[] {
  return typeof form === 'string'
    ? (form.toUpperCase().split('').filter((c) => c === 'W' || c === 'D' || c === 'L') as FormResult[])
    : [];
}

// ESPN key events, reduced to the ones that matter and labelled in Spanish
function parseKeyEvent(ev: any, homeId: string): MatchEvent | null {
  const kind = String(ev.type?.type || '');
  const names: string[] = (ev.participants || []).map((p: any) => p.athlete?.displayName).filter(Boolean);
  const base = {
    minute: ev.clock?.displayValue || '',
    team: ev.team?.id ? (String(ev.team.id) === homeId ? ('home' as const) : ('away' as const)) : undefined,
  };
  if (kind === 'own-goal') return { ...base, type: 'goal', text: 'Autogol a favor', player: names[0] };
  if (kind.startsWith('penalty')) {
    const scored = kind.includes('scored');
    return { ...base, type: scored ? 'goal' : 'penalty_missed', text: scored ? 'Gol de penalti' : 'Penalti fallado', player: names[0] };
  }
  if (kind.startsWith('goal')) return { ...base, type: 'goal', text: 'Gol', player: names[0], assist: names[1] };
  if (kind.includes('red-card')) return { ...base, type: 'red_card', text: 'Tarjeta roja', player: names[0] };
  if (kind.includes('yellow-card')) return { ...base, type: 'yellow_card', text: 'Tarjeta amarilla', player: names[0] };
  if (kind === 'substitution') return { ...base, type: 'sub', text: 'Sustitución', subIn: names[0], subOut: names[1] };
  if (kind.startsWith('var')) return { ...base, type: 'var', text: 'Revisión de VAR' };
  return null;
}

/** espnId: the league inside ESPN's list of all leagues; null when ESPN has nothing for it. */
export const LEAGUES_CONFIG = [
  // National Teams & International Competitions (Priority)
  { slug: 'fifa.friendly', espnId: '3922', code: 'INT', name: 'Amistosos Internacionales', icon: '⚽' },
  { slug: 'uefa.nations', espnId: '2395', code: 'UNL', name: 'Liga de Naciones de la UEFA', icon: '🇪🇺' },
  { slug: 'fifa.world', espnId: '606', code: 'WCQ', name: 'Eliminatorias Copa del Mundo', icon: '🏆' },
  { slug: 'conmebol.copa', espnId: null, code: 'COP', name: 'Copa América', icon: '🌎' },
  { slug: 'concacaf.nations', espnId: null, code: 'CNL', name: 'Liga de Naciones de la CONCACAF', icon: '🌎' },
  { slug: 'caf.nations', espnId: '3908', code: 'AFCON', name: 'Copa Africana de Naciones', icon: '🌍' },
  { slug: 'afc.asian.cup', espnId: '20219', code: 'ACUP', name: 'Copa Asiática de la AFC', icon: '🌏' },

  // Elite European Leagues & Tournaments
  { slug: 'uefa.champions', espnId: '775', code: 'UCL', name: 'Liga de Campeones de la UEFA', icon: '⭐' },
  { slug: 'uefa.europa', espnId: '776', code: 'UEL', name: 'Liga Europa de la UEFA', icon: '🏆' },
  { slug: 'uefa.europa.conf', espnId: '20296', code: 'UECL', name: 'Liga Conferencia de la UEFA', icon: '🎖️' },
  { slug: 'eng.1', espnId: '700', code: 'EPL', name: 'Premier League', icon: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { slug: 'esp.1', espnId: '740', code: 'ESP', name: 'LaLiga EA Sports', icon: '🇪🇸' },
  { slug: 'ita.1', espnId: '730', code: 'ITA', name: 'Serie A', icon: '🇮🇹' },
  { slug: 'ger.1', espnId: '720', code: 'GER', name: 'Bundesliga', icon: '🇩🇪' },
  { slug: 'fra.1', espnId: '710', code: 'FRA', name: 'Ligue 1', icon: '🇫🇷' },
  { slug: 'por.1', espnId: '715', code: 'POR', name: 'Primeira Liga de Portugal', icon: '🇵🇹' },
  { slug: 'ned.1', espnId: '725', code: 'NED', name: 'Eredivisie', icon: '🇳🇱' },
  { slug: 'tur.1', espnId: '3946', code: 'TUR', name: 'Superliga de Turquía', icon: '🇹🇷' },
  { slug: 'bel.1', espnId: '3901', code: 'BEL', name: 'Pro League de Bélgica', icon: '🇧🇪' },
  { slug: 'sco.1', espnId: '735', code: 'SCO', name: 'Premiership de Escocia', icon: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  { slug: 'gre.1', espnId: '3955', code: 'GRE', name: 'Superliga de Grecia', icon: '🇬🇷' },
  { slug: 'aut.1', espnId: '3907', code: 'AUT', name: 'Bundesliga de Austria', icon: '🇦🇹' },
  { slug: 'sui.1', espnId: '3944', code: 'SUI', name: 'Superliga de Suiza', icon: '🇨🇭' },
  { slug: 'den.1', espnId: '3913', code: 'DEN', name: 'Superliga de Dinamarca', icon: '🇩🇰' },
  { slug: 'nor.1', espnId: '3960', code: 'NOR', name: 'Eliteserien de Noruega', icon: '🇳🇴' },
  { slug: 'swe.1', espnId: '3945', code: 'SWE', name: 'Allsvenskan de Suecia', icon: '🇸🇪' },
  { slug: 'pol.1', espnId: null, code: 'POL', name: 'Ekstraklasa de Polonia', icon: '🇵🇱' },
  { slug: 'esp.2', espnId: '3921', code: 'ESP2', name: 'LaLiga Hypermotion', icon: '🇪🇸' },

  // South American Leagues & Tournaments
  { slug: 'col.1', espnId: '650', code: 'COL', name: 'Liga BetPlay Colombia', icon: '🇨🇴' },
  { slug: 'bra.1', espnId: '630', code: 'BRA', name: 'Brasileirão Série A', icon: '🇧🇷' },
  { slug: 'arg.1', espnId: '745', code: 'ARG', name: 'Liga Profesional Argentina', icon: '🇦🇷' },
  { slug: 'uru.1', espnId: '680', code: 'URU', name: 'Primera División de Uruguay', icon: '🇺🇾' },
  { slug: 'chi.1', espnId: '640', code: 'CHI', name: 'Primera División de Chile', icon: '🇨🇱' },
  { slug: 'ecu.1', espnId: '660', code: 'ECU', name: 'LigaPro de Ecuador', icon: '🇪🇨' },
  { slug: 'par.1', espnId: '3934', code: 'PAR', name: 'Primera División de Paraguay', icon: '🇵🇾' },
  { slug: 'per.1', espnId: '670', code: 'PER', name: 'Liga 1 de Perú', icon: '🇵🇪' },
  { slug: 'conmebol.libertadores', espnId: '783', code: 'LIB', name: 'Copa Libertadores', icon: '🌎' },
  { slug: 'conmebol.sudamericana', espnId: '5454', code: 'SUD', name: 'Copa Sudamericana', icon: '🛡️' },
  { slug: 'conmebol.recopa', espnId: '8333', code: 'REC', name: 'Recopa Sudamericana', icon: '🛡️' },

  // Other Prominent Global Leagues
  { slug: 'mex.1', espnId: '760', code: 'LMX', name: 'Liga MX', icon: '🇲🇽' },
  { slug: 'usa.1', espnId: '770', code: 'MLS', name: 'Major League Soccer (MLS)', icon: '🇺🇸' },
  { slug: 'ksa.1', espnId: '21231', code: 'KSA', name: 'Liga Profesional Saudí', icon: '🇸🇦' },
  { slug: 'jpn.1', espnId: '750', code: 'JPN', name: 'J1 League de Japón', icon: '🇯🇵' },
  { slug: 'kor.1', espnId: null, code: 'KOR', name: 'K League 1 de Corea', icon: '🇰🇷' },
  { slug: 'aus.1', espnId: '3906', code: 'AUS', name: 'A-League de Australia', icon: '🇦🇺' },
  { slug: 'egy.1', espnId: null, code: 'EGY', name: 'Premier League de Egipto', icon: '🇪🇬' },
];

function parseOddsValue(odds: any): number | null {
  if (odds === undefined || odds === null || odds === '') return null;
  if (String(odds).trim().toUpperCase() === 'EVEN') return 2;
  let num: number;
  if (typeof odds === 'number') {
    num = odds;
  } else {
    const clean = String(odds).trim().replace('+', '');
    num = parseFloat(clean);
  }
  if (isNaN(num)) return null;

  // If already decimal odds (e.g. 1.57, 2.30, 3.40, 1.11, etc.)
  if (num > 1.01 && num < 60) {
    return parseFloat(num.toFixed(2));
  }

  // American format odds:
  if (num > 0) {
    return parseFloat(((num / 100) + 1).toFixed(2));
  } else if (num < 0) {
    return parseFloat(((100 / Math.abs(num)) + 1).toFixed(2));
  }
  return null;
}

// In-memory cache for scoreboards (12s, or 1 min for other days with nothing in play) and summaries (12s)
const scoreboardCache = new Map<string, { data: RawEspnMatch[]; timestamp: number }>();
const summaryCache = new Map<string, { data: any; timestamp: number }>();

// Fetch exact real statistics, lineups and events from match summary endpoint
export async function fetchRawSummary(leagueSlug: string, eventId: string): Promise<any | null> {
  return espnFresh(`https://site.api.espn.com/apis/site/v2/sports/soccer/${leagueSlug}/summary?event=${eventId}`);
}

export async function fetchExactMatchStats(leagueSlug: string, eventId: string) {
  const cacheKey = `${leagueSlug}_${eventId}`;
  const cached = summaryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 12000) {
    return cached.data;
  }

  try {
    const data = await fetchRawSummary(leagueSlug, eventId);
    if (!data) return null;
    const teams: any[] = data.boxscore?.teams || [];
    const headerTeams: any[] = data.header?.competitions?.[0]?.competitors || [];
    if (teams.length < 2 && headerTeams.length < 2) return null;

    const homeId = String(headerTeams.find((c) => c.homeAway === 'home')?.team?.id || teams[0]?.team?.id || '');
    const homeBox = teams.find((t) => t.homeAway === 'home') || teams[0];
    const awayBox = teams.find((t) => t.homeAway === 'away') || teams[1];

    const pair = (statName: string): StatPair =>
      [homeBox, awayBox].map((box) => {
        const val = parseFloat(box?.statistics?.find((s: any) => s.name === statName)?.displayValue);
        return isNaN(val) ? null : val;
      }) as StatPair;
    const combine = (fn: (side: 0 | 1) => number | null): StatPair => [fn(0), fn(1)];

    const shotsTotal = pair('totalShots');
    const shotsOnTarget = pair('shotsOnTarget');
    const blockedShots = pair('blockedShots');
    const passesTotal = pair('totalPasses');
    const passesCompleted = pair('accuratePasses');

    const events = (Array.isArray(data.keyEvents) ? data.keyEvents : [])
      .map((ev: any) => parseKeyEvent(ev, homeId))
      .filter((ev: MatchEvent | null): ev is MatchEvent => ev !== null);

    // Lineups: only once ESPN has published who starts
    const rosterFor = (side: 'home' | 'away') => (data.rosters || []).find((r: any) => r.homeAway === side);
    const mapPlayers = (roster: any, starters: boolean) =>
      (roster?.roster || [])
        .filter((p: any) => Boolean(p.starter) === starters)
        .map((p: any) => ({
          name: p.athlete?.displayName || p.athlete?.shortName || 'No disponible',
          position: p.position?.abbreviation || '',
          jersey: p.jersey || '-',
        }));
    const homeRoster = rosterFor('home');
    const awayRoster = rosterFor('away');
    const homeXI = mapPlayers(homeRoster, true);
    const awayXI = mapPlayers(awayRoster, true);
    const rosters =
      homeXI.length || awayXI.length
        ? {
            formationHome: homeRoster?.formation,
            formationAway: awayRoster?.formation,
            home: homeXI,
            away: awayXI,
            benchHome: mapPlayers(homeRoster, false),
            benchAway: mapPlayers(awayRoster, false),
          }
        : undefined;

    // Previous meetings, without the match being viewed
    const h2h = (data.seasonseries?.[0]?.events || [])
      .filter((ev: any) => String(ev.id) !== String(eventId) && (ev.statusType?.state === 'post' || ev.status === 'post'))
      .map((ev: any) => {
        const h = ev.competitors?.find((c: any) => c.homeAway === 'home');
        const a = ev.competitors?.find((c: any) => c.homeAway === 'away');
        const hs = parseInt(String(h?.score ?? ''), 10);
        const as = parseInt(String(a?.score ?? ''), 10);
        if (isNaN(hs) || isNaN(as)) return null;
        return {
          date: new Date(ev.date).toLocaleDateString('es-CO', {
            timeZone: 'America/Bogota', day: 'numeric', month: 'short', year: 'numeric',
          }),
          home: translateTeamName(h.team?.displayName || 'Local'),
          away: translateTeamName(a.team?.displayName || 'Visitante'),
          score: `${hs} - ${as}`,
          winner: hs > as ? 'home' : hs < as ? 'away' : 'draw',
        };
      })
      .filter(Boolean);

    const result = {
      detailedStats: {
        shotsTotal,
        shotsOnTarget,
        shotsOffTarget: combine((i) => {
          const [t, on, bl] = [shotsTotal[i], shotsOnTarget[i], blockedShots[i]];
          return t === null || on === null || bl === null ? null : Math.max(0, t - on - bl);
        }),
        blockedShots,
        possession: pair('possessionPct'),
        passesTotal,
        passesCompleted,
        passAccuracy: combine((i) => {
          const [t, ok] = [passesTotal[i], passesCompleted[i]];
          return t && ok !== null ? Math.round((ok / t) * 100) : null;
        }),
        fouls: pair('foulsCommitted'),
        yellowCards: pair('yellowCards'),
        redCards: pair('redCards'),
        offsides: pair('offsides'),
        corners: pair('wonCorners'),
        saves: pair('saves'),
        xg: pair('expectedGoals'),
      },
      events,
      rosters,
      h2h,
      referee: (data.gameInfo?.officials?.[0]?.displayName as string | undefined) || null,
      venue: (data.gameInfo?.venue?.fullName as string | undefined) || null,
    };

    summaryCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (e) {
    console.error('Error fetching match summary:', e);
    return null;
  }
}

type League = (typeof LEAGUES_CONFIG)[number];

/** Matches in a league scoreboard, which covers a day (YYYYMMDD) or a whole month (YYYYMM). */
function parseScoreboard(league: League, data: any): RawEspnMatch[] {
  const results: RawEspnMatch[] = [];
  const events = data?.events || [];
  try {
    for (const ev of events) {
      const comp = ev.competitions?.[0];
      if (!comp) continue;

      const homeComp = comp.competitors?.find((c: any) => c.homeAway === 'home');
      const awayComp = comp.competitors?.find((c: any) => c.homeAway === 'away');
      if (!homeComp || !awayComp) continue;

      const state = ev.status?.type?.state; // 'in', 'pre', 'post'
      const statusName = (ev.status?.type?.name || '').toLowerCase();
      const statusDesc = (ev.status?.type?.description || '').toLowerCase();

      let matchStatus: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'SUSPENDED' = 'SCHEDULED';
      if (state === 'in') {
        matchStatus = 'LIVE';
      } else if (state === 'post' || statusName.includes('ft') || statusDesc.includes('final')) {
        matchStatus = 'FINISHED';
      } else if (statusName.includes('post') || statusDesc.includes('aplazado') || statusDesc.includes('postponed')) {
        matchStatus = 'POSTPONED';
      } else if (statusName.includes('canc') || statusDesc.includes('cancelado') || statusDesc.includes('cancelled')) {
        matchStatus = 'CANCELLED';
      } else if (statusName.includes('susp') || statusDesc.includes('suspendido') || statusDesc.includes('suspended')) {
        matchStatus = 'SUSPENDED';
      } else {
        matchStatus = 'SCHEDULED';
      }

      const clockDisplay = ev.status?.type?.detail || ev.status?.displayClock || statusDesc;
      const minuteNum = parseInt(String(ev.status?.displayClock || '').replace("'", ''), 10) || undefined;

      // Odds exactly as ESPN publishes them (a single bookmaker, normally DraftKings)
      const rawOdds = comp.odds?.[0];

      const homeRaw = rawOdds?.moneyline?.home?.close?.odds ?? 
                      rawOdds?.moneyline?.home?.open?.odds ?? 
                      rawOdds?.moneyline?.home?.current?.odds ?? 
                      rawOdds?.home?.close?.odds ?? 
                      rawOdds?.home?.odds ?? 
                      rawOdds?.homeOdds?.moneyLine;

      const drawRaw = rawOdds?.moneyline?.draw?.close?.odds ?? 
                      rawOdds?.moneyline?.draw?.open?.odds ?? 
                      rawOdds?.moneyline?.draw?.current?.odds ?? 
                      rawOdds?.draw?.close?.odds ?? 
                      rawOdds?.draw?.odds ?? 
                      rawOdds?.drawOdds?.moneyLine;

      const awayRaw = rawOdds?.moneyline?.away?.close?.odds ?? 
                      rawOdds?.moneyline?.away?.open?.odds ?? 
                      rawOdds?.moneyline?.away?.current?.odds ?? 
                      rawOdds?.away?.close?.odds ?? 
                      rawOdds?.away?.odds ?? 
                      rawOdds?.awayOdds?.moneyLine;

      const overRaw = rawOdds?.total?.over?.close?.odds ?? 
                      rawOdds?.total?.over?.open?.odds ?? 
                      rawOdds?.total?.over?.current?.odds ?? 
                      rawOdds?.over?.close?.odds ?? 
                      rawOdds?.over?.odds;

      const underRaw = rawOdds?.total?.under?.close?.odds ?? 
                       rawOdds?.total?.under?.open?.odds ?? 
                       rawOdds?.total?.under?.current?.odds ?? 
                       rawOdds?.under?.close?.odds ?? 
                       rawOdds?.under?.odds;

      const oddHome = parseOddsValue(homeRaw);
      const oddDraw = parseOddsValue(drawRaw);
      const oddAway = parseOddsValue(awayRaw);
      const totalLine = typeof rawOdds?.overUnder === 'number' ? rawOdds.overUnder : null;
      const totalOver = totalLine !== null ? parseOddsValue(overRaw) : null;
      const totalUnder = totalLine !== null ? parseOddsValue(underRaw) : null;
      const hasRealOdds = oddHome !== null && oddAway !== null;

      // Format explicitly in Colombia Time (America/Bogota, UTC-5)
      const matchDate = new Date(ev.date);
      const dateKeyFormatted = matchDate.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
      const colombiaHour = matchDate.toLocaleTimeString('es-CO', {
        timeZone: 'America/Bogota',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const kickoffHours = `${colombiaHour} COT`;
      const dateFormatted = `${matchDate.toLocaleDateString('es-CO', {
        timeZone: 'America/Bogota',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })} • ${kickoffHours}`;

      const isFinished = matchStatus === 'FINISHED';
      const isLive = matchStatus === 'LIVE';

      const homeScore = (isLive || isFinished) ? parseInt(homeComp.score || '0', 10) : null;
      const awayScore = (isLive || isFinished) ? parseInt(awayComp.score || '0', 10) : null;

      results.push({
        id: String(ev.id),
        league: league.name,
        leagueCode: league.code,
        leagueSlug: league.slug,
        round: comp.round || null,
        status: matchStatus,
        minute: minuteNum,
        timeDisplay: matchStatus === 'LIVE' ? clockDisplay : matchStatus === 'FINISHED' ? 'Finalizado' : kickoffHours,
        startTime: kickoffHours,
        dateKey: dateKeyFormatted,
        dateFormatted,
        stadium: comp.venue?.fullName || null,
        homeTeam: {
          id: homeComp.team?.id || '',
          name: translateTeamName(homeComp.team?.displayName || 'Local'),
          shortName: homeComp.team?.abbreviation || 'LOC',
          color: homeComp.team?.color || null,
          altColor: homeComp.team?.alternateColor || null,
          logo: homeComp.team?.logo || 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo.png',
          score: homeScore,
          record: homeComp.records?.[0]?.summary,
          form: parseForm(homeComp.form),
        },
        awayTeam: {
          id: awayComp.team?.id || '',
          name: translateTeamName(awayComp.team?.displayName || 'Visitante'),
          shortName: awayComp.team?.abbreviation || 'VIS',
          color: awayComp.team?.color || null,
          altColor: awayComp.team?.alternateColor || null,
          logo: awayComp.team?.logo || 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo.png',
          score: awayScore,
          record: awayComp.records?.[0]?.summary,
          form: parseForm(awayComp.form),
        },
        odds: {
          home: oddHome,
          draw: oddDraw,
          away: oddAway,
          totalLine,
          totalOver,
          totalUnder,
          provider: hasRealOdds ? rawOdds?.provider?.name || null : null,
          hasRealOdds,
        },
        refereeName: comp.officials?.[0]?.displayName || null,
      });
    }
  } catch (err) {
    console.error(`Error reading league ${league.slug}:`, err);
  }
  return results;
}

const leagueByEspnId = new Map(LEAGUES_CONFIG.flatMap((l) => (l.espnId ? [[l.espnId, l] as const] : [])));

/** ESPN's list with every league it covers, in one answer. Only the leagues of this app are kept. */
function parseAllLeagues(data: any): RawEspnMatch[] {
  if (!Array.isArray(data?.events)) throw new Error('ESPN sent no list of matches');
  const byLeague = new Map<League, any[]>();
  for (const ev of data.events) {
    const league = leagueByEspnId.get(String(ev.uid || '').match(/~l:(\d+)/)?.[1] || '');
    if (league) byLeague.set(league, [...(byLeague.get(league) || []), ev]);
  }
  // In the order of LEAGUES_CONFIG, so that the list never changes places between loads
  return LEAGUES_CONFIG.flatMap((league) => (byLeague.has(league) ? parseScoreboard(league, { events: byLeague.get(league) }) : []));
}

/** The slow way, one request per league: only when the list with all of them fails. */
async function loadLeagueByLeague(compactDate: string, known: RawEspnMatch[]): Promise<RawEspnMatch[]> {
  let leaguesLoaded = 0;
  const lists = await Promise.all(
    LEAGUES_CONFIG.filter((l) => l.espnId).map(async (league) => {
      try {
        const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${compactDate}`;
        const matches = parseScoreboard(league, await espnJson(url));
        leaguesLoaded++;
        return matches;
      } catch (err) {
        console.error(`League ${league.slug} not loaded:`, String(err));
        // Keep what was already known rather than making its matches disappear
        return known.filter((m) => m.leagueSlug === league.slug);
      }
    })
  );
  if (leaguesLoaded === 0) throw new Error('ESPN did not respond for any league');
  return lists.flat();
}

const loadingDays = new Map<string, Promise<RawEspnMatch[]>>();

/** Matches of a day. The list, its markets and its trends ask at the same time: they share one load. */
export function fetchRealMatches(dateStr?: string): Promise<RawEspnMatch[]> {
  const key = dateStr || '';
  let loading = loadingDays.get(key);
  if (!loading) {
    loading = loadMatchesOfDay(dateStr).finally(() => loadingDays.delete(key));
    loadingDays.set(key, loading);
  }
  return loading;
}

async function loadMatchesOfDay(dateStr?: string): Promise<RawEspnMatch[]> {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const targetDate = dateStr || today;
  const cacheKey = `matches_${targetDate}`;

  const cached = scoreboardCache.get(cacheKey);
  const isQuietDay = targetDate !== today && !cached?.data.some((m) => m.status === 'LIVE');
  if (cached && Date.now() - cached.timestamp < (isQuietDay ? 60000 : 12000)) {
    return cached.data;
  }

  const compact = targetDate.replace(/-/g, '');
  let results: RawEspnMatch[];
  try {
    results = parseAllLeagues(await espnJson(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${compact}&limit=1000`));
  } catch (err) {
    if (err instanceof EspnPausedError) throw err;
    console.error(`All leagues of ${targetDate} not loaded, asking one by one:`, String(err));
    results = await loadLeagueByLeague(compact, cached?.data || []);
  }

  // Only the matches of that day in Colombia
  const strictFiltered = results.filter((m) => m.dateKey === targetDate);
  scoreboardCache.set(cacheKey, { data: strictFiltered, timestamp: Date.now() });
  return strictFiltered;
}

/** Matches of several days, for the search. A day that fails is named in `failedDays`. */
export async function fetchMatchesOfDays(days: string[]) {
  const answers = await Promise.allSettled(days.map((d) => fetchRealMatches(d)));
  const failedDays = days.filter((_, i) => answers[i].status === 'rejected');
  if (failedDays.length === days.length) throw (answers[0] as PromiseRejectedResult).reason;
  return { matches: answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : [])), failedDays };
}
