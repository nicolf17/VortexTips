import type { Match, MatchOdds, VerifiedMatchStats } from '../src/types/football.ts';
// Real-World Football Data Service from ESPN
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
export interface RawEspnMatch {
  id: string;
  league: string;
  leagueCode: string;
  leagueSlug: string;
  round: string;
  status: 'SCHEDULED' | 'LIVE' | 'FINISHED' | 'POSTPONED' | 'CANCELLED' | 'SUSPENDED';
  minute?: number;
  timeDisplay: string;
  dateKey: string;
  dateFormatted: string;
  stadium: string;
  homeTeam: {
    id: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
    record?: string;
  };
  awayTeam: {
    id: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
    record?: string;
  };
  odds?: MatchOdds;
  detailedStats?: VerifiedMatchStats;
  refereeName?: string;
  events?: Array<{
    type: string;
    minute: string;
    text: string;
    team?: 'home' | 'away';
  }>;
  rosters?: Match['rosters'];
}

export const LEAGUES_CONFIG = [
  // National Teams & International Competitions (Priority)
  { slug: 'fifa.friendly', code: 'INT', name: 'Amistosos Internacionales', icon: '⚽' },
  { slug: 'uefa.nations', code: 'UNL', name: 'Liga de Naciones de la UEFA', icon: '🇪🇺' },
  { slug: 'fifa.world', code: 'WCQ', name: 'Eliminatorias Copa del Mundo', icon: '🏆' },
  { slug: 'conmebol.copa', code: 'COP', name: 'Copa América', icon: '🌎' },
  { slug: 'concacaf.nations', code: 'CNL', name: 'Liga de Naciones de la CONCACAF', icon: '🌎' },
  { slug: 'caf.nations', code: 'AFCON', name: 'Copa Africana de Naciones', icon: '🌍' },
  { slug: 'afc.asian.cup', code: 'ACUP', name: 'Copa Asiática de la AFC', icon: '🌏' },

  // Elite European Leagues & Tournaments
  { slug: 'uefa.champions', code: 'UCL', name: 'Liga de Campeones de la UEFA', icon: '⭐' },
  { slug: 'uefa.europa', code: 'UEL', name: 'Liga Europa de la UEFA', icon: '🏆' },
  { slug: 'uefa.europa.conf', code: 'UECL', name: 'Liga Conferencia de la UEFA', icon: '🎖️' },
  { slug: 'eng.1', code: 'EPL', name: 'Premier League', icon: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { slug: 'esp.1', code: 'ESP', name: 'LaLiga EA Sports', icon: '🇪🇸' },
  { slug: 'ita.1', code: 'ITA', name: 'Serie A', icon: '🇮🇹' },
  { slug: 'ger.1', code: 'GER', name: 'Bundesliga', icon: '🇩🇪' },
  { slug: 'fra.1', code: 'FRA', name: 'Ligue 1', icon: '🇫🇷' },
  { slug: 'por.1', code: 'POR', name: 'Primeira Liga de Portugal', icon: '🇵🇹' },
  { slug: 'ned.1', code: 'NED', name: 'Eredivisie', icon: '🇳🇱' },
  { slug: 'tur.1', code: 'TUR', name: 'Superliga de Turquía', icon: '🇹🇷' },
  { slug: 'bel.1', code: 'BEL', name: 'Pro League de Bélgica', icon: '🇧🇪' },
  { slug: 'sco.1', code: 'SCO', name: 'Premiership de Escocia', icon: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  { slug: 'gre.1', code: 'GRE', name: 'Superliga de Grecia', icon: '🇬🇷' },
  { slug: 'aut.1', code: 'AUT', name: 'Bundesliga de Austria', icon: '🇦🇹' },
  { slug: 'sui.1', code: 'SUI', name: 'Superliga de Suiza', icon: '🇨🇭' },
  { slug: 'den.1', code: 'DEN', name: 'Superliga de Dinamarca', icon: '🇩🇰' },
  { slug: 'nor.1', code: 'NOR', name: 'Eliteserien de Noruega', icon: '🇳🇴' },
  { slug: 'swe.1', code: 'SWE', name: 'Allsvenskan de Suecia', icon: '🇸🇪' },
  { slug: 'pol.1', code: 'POL', name: 'Ekstraklasa de Polonia', icon: '🇵🇱' },
  { slug: 'eng.2', code: 'EFL', name: 'EFL Championship', icon: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  { slug: 'esp.2', code: 'ESP2', name: 'LaLiga Hypermotion', icon: '🇪🇸' },

  // South American Leagues & Tournaments
  { slug: 'col.1', code: 'COL', name: 'Liga BetPlay Colombia', icon: '🇨🇴' },
  { slug: 'bra.1', code: 'BRA', name: 'Brasileirão Série A', icon: '🇧🇷' },
  { slug: 'arg.1', code: 'ARG', name: 'Liga Profesional Argentina', icon: '🇦🇷' },
  { slug: 'uru.1', code: 'URU', name: 'Primera División de Uruguay', icon: '🇺🇾' },
  { slug: 'chi.1', code: 'CHI', name: 'Primera División de Chile', icon: '🇨🇱' },
  { slug: 'ecu.1', code: 'ECU', name: 'LigaPro de Ecuador', icon: '🇪🇨' },
  { slug: 'par.1', code: 'PAR', name: 'Primera División de Paraguay', icon: '🇵🇾' },
  { slug: 'per.1', code: 'PER', name: 'Liga 1 de Perú', icon: '🇵🇪' },
  { slug: 'conmebol.libertadores', code: 'LIB', name: 'Copa Libertadores', icon: '🌎' },
  { slug: 'conmebol.sudamericana', code: 'SUD', name: 'Copa Sudamericana', icon: '🛡️' },
  { slug: 'conmebol.recopa', code: 'REC', name: 'Recopa Sudamericana', icon: '🛡️' },

  // Other Prominent Global Leagues
  { slug: 'mex.1', code: 'LMX', name: 'Liga MX', icon: '🇲🇽' },
  { slug: 'usa.1', code: 'MLS', name: 'Major League Soccer (MLS)', icon: '🇺🇸' },
  { slug: 'ksa.1', code: 'KSA', name: 'Liga Profesional Saudí', icon: '🇸🇦' },
  { slug: 'jpn.1', code: 'JPN', name: 'J1 League de Japón', icon: '🇯🇵' },
  { slug: 'kor.1', code: 'KOR', name: 'K League 1 de Corea', icon: '🇰🇷' },
  { slug: 'aus.1', code: 'AUS', name: 'A-League de Australia', icon: '🇦🇺' },
  { slug: 'egy.1', code: 'EGY', name: 'Premier League de Egipto', icon: '🇪🇬' },
];

function parseOddsValue(odds: any): number | null {
  if (odds === undefined || odds === null || odds === '') return null;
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

// In-memory cache for scoreboards (30s) and summaries (60s)
const scoreboardCache = new Map<string, { data: RawEspnMatch[]; timestamp: number }>();
const summaryCache = new Map<string, { data: any; timestamp: number }>();

const rawSummaryCache = new Map<string, { data: any; timestamp: number }>();

// Raw ESPN summary payload, shared by the match stats and the dossier
export async function fetchRawMatchSummary(leagueSlug: string, eventId: string): Promise<any | null> {
  const cacheKey = `${leagueSlug}_${eventId}`;
  const cached = rawSummaryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 60000) {
    return cached.data;
  }
  const url = `http://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(leagueSlug)}/summary?event=${encodeURIComponent(eventId)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return null;
  const data = await res.json();
  rawSummaryCache.set(cacheKey, { data, timestamp: Date.now() });
  return data;
}

// Fetch exact real statistics, lineups and events from match summary endpoint
export async function fetchExactMatchStats(leagueSlug: string, eventId: string) {
  const cacheKey = `${leagueSlug}_${eventId}`;
  const cached = summaryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 60000) {
    return cached.data;
  }

  try {
    const data = await fetchRawMatchSummary(leagueSlug, eventId);
    if (!data) return null;
    const teams: any[] = data.boxscore?.teams || [];

    // Only values ESPN actually reported for both teams; anything missing stays undefined
    const getPair = (statName: string): [number, number] | undefined => {
      const [home, away] = [0, 1].map((idx) =>
        parseFloat(teams[idx]?.statistics?.find((st: any) => st.name === statName)?.displayValue)
      );
      return Number.isNaN(home) || Number.isNaN(away) ? undefined : [home, away];
    };

    const possession = getPair('possessionPct');
    const stats: VerifiedMatchStats = {
      possession: possession && [Math.round(possession[0]), Math.round(possession[1])],
      shotsTotal: getPair('totalShots'),
      shotsOnTarget: getPair('shotsOnTarget'),
      blockedShots: getPair('blockedShots'),
      corners: getPair('wonCorners'),
      fouls: getPair('foulsCommitted'),
      yellowCards: getPair('yellowCards'),
      redCards: getPair('redCards'),
      offsides: getPair('offsides'),
      saves: getPair('saves'),
      passesTotal: getPair('totalPasses'),
      passesCompleted: getPair('accuratePasses'),
    };
    const detailedStats = Object.values(stats).some(Boolean)
      ? { ...stats, source: 'ESPN Summary Boxscore' }
      : undefined;

    // Parse events (goals, cards, substitutions)
    const events: Array<{ type: string; minute: string; text: string; team?: 'home' | 'away' }> = [];
    const homeTeamId = data.header?.competitions?.[0]?.competitors?.find((c: any) => c.homeAway === 'home')?.team?.id;
    if (Array.isArray(data.keyEvents)) {
      data.keyEvents.forEach((ev: any) => {
        if (ev.type?.text && ev.text) {
          events.push({
            type: ev.type.text,
            minute: ev.clock?.displayValue || '',
            text: ev.text,
            team: !ev.team?.id || !homeTeamId ? undefined : String(ev.team.id) === String(homeTeamId) ? 'home' : 'away',
          });
        }
      });
    }

    // Parse lineups/rosters
    let rosters: Match['rosters'];
    const [homeRoster, awayRoster] = Array.isArray(data.rosters) ? data.rosters : [];
    const pickPlayers = (team: any, starter: boolean) =>
      (team?.roster || [])
        .filter((p: any) => Boolean(p.starter) === starter)
        .map((p: any) => ({
          name: p.athlete?.displayName || p.athlete?.shortName || 'Jugador',
          position: p.position?.displayName || p.position?.abbreviation || '',
          jersey: p.jersey || '-',
        }));
    const homeStarters = pickPlayers(homeRoster, true);
    const awayStarters = pickPlayers(awayRoster, true);
    if (homeStarters.length && awayStarters.length) {
      rosters = {
        formationHome: homeRoster.formation,
        formationAway: awayRoster.formation,
        home: homeStarters,
        away: awayStarters,
        benchHome: pickPlayers(homeRoster, false),
        benchAway: pickPlayers(awayRoster, false),
      };
    }

    const result = {
      detailedStats,
      events,
      rosters,
      referee: data.gameInfo?.officials?.[0]?.displayName,
      venue: data.gameInfo?.venue?.fullName,
    };

    summaryCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (e) {
    console.error('Error fetching match summary:', e);
    return null;
  }
}

// Fetch real matches across all top leagues
export async function fetchRealMatches(dateStr?: string): Promise<RawEspnMatch[]> {
  const targetDate = dateStr || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const formattedDateParam = targetDate.replace(/-/g, '');
  const dateParam = formattedDateParam ? `?dates=${formattedDateParam}` : '';
  const cacheKey = `matches_${targetDate}`;

  const cached = scoreboardCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 15000) {
    return cached.data;
  }

  const results: RawEspnMatch[] = [];

  await Promise.allSettled(
    LEAGUES_CONFIG.map(async (league) => {
      try {
        const url = `http://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard${dateParam}`;
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!res.ok) return;

        const data = await res.json();
        const events = data.events || [];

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

          // Odds exactly as published by the provider in the ESPN feed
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

          const home = parseOddsValue(homeRaw);
          const draw = parseOddsValue(drawRaw);
          const away = parseOddsValue(awayRaw);
          // The feed's total line varies per match; only a 2.5 line can be shown as "+/- 2.5"
          const isLine25 = Number(rawOdds?.overUnder) === 2.5;
          const odds: MatchOdds | undefined =
            home !== null && draw !== null && away !== null
              ? {
                  home,
                  draw,
                  away,
                  over25: (isLine25 && parseOddsValue(overRaw)) || undefined,
                  under25: (isLine25 && parseOddsValue(underRaw)) || undefined,
                  provider: rawOdds?.provider?.name || 'ESPN',
                }
              : undefined;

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

          // Accurate stats: Do not invent stats if the match is scheduled and has not kicked off
          const isFinished = matchStatus === 'FINISHED';
          const isLive = matchStatus === 'LIVE';

          const homeScore = (isLive || isFinished) ? parseInt(homeComp.score || '0', 10) : null;
          const awayScore = (isLive || isFinished) ? parseInt(awayComp.score || '0', 10) : null;

            results.push({
            id: String(ev.id),
            league: league.name,
            leagueCode: league.code,
            leagueSlug: league.slug,
            round: comp.round || 'Jornada Regular',
            status: matchStatus,
            minute: minuteNum,
            timeDisplay: matchStatus === 'LIVE' ? clockDisplay : matchStatus === 'FINISHED' ? 'Finalizado' : kickoffHours,
            dateKey: dateKeyFormatted,
            dateFormatted,
            stadium: comp.venue?.fullName || '',
            homeTeam: {
              id: homeComp.team?.id || '',
              name: translateTeamName(homeComp.team?.displayName || 'Local'),
              shortName: homeComp.team?.abbreviation || 'LOC',
              logo: homeComp.team?.logo || 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo.png',
              score: homeScore,
              record: homeComp.records?.[0]?.summary,
            },
            awayTeam: {
              id: awayComp.team?.id || '',
              name: translateTeamName(awayComp.team?.displayName || 'Visitante'),
              shortName: awayComp.team?.abbreviation || 'VIS',
              logo: awayComp.team?.logo || 'https://a.espncdn.com/i/teamlogos/soccer/500/default-team-logo.png',
              score: awayScore,
              record: awayComp.records?.[0]?.summary,
            },
            odds,
            refereeName: comp.officials?.[0]?.displayName,
          });
        }
      } catch (err) {
        console.error(`Error fetching league ${league.slug}:`, err);
      }
    })
  );

  // Strict filtering by targetDate (America/Bogota) with zero mock fallback mixing
  const strictFiltered = results.filter((m) => m.dateKey === targetDate);

  // Pre-fetch exact boxscores for LIVE matches and the first few finished matches to ensure 100% exact stats
  const activeOrRecent = strictFiltered.filter((m) => m.status === 'LIVE' || m.status === 'FINISHED').slice(0, 10);
  await Promise.allSettled(
    activeOrRecent.map(async (m) => {
      try {
        const exact = await fetchExactMatchStats(m.leagueSlug, m.id);
        if (exact) {
          m.detailedStats = exact.detailedStats;
          m.events = exact.events;
          m.rosters = exact.rosters;
          if (exact.referee) m.refereeName = exact.referee;
          if (exact.venue) m.stadium = exact.venue;
        }
      } catch (e) {
        // Continue with baseline
      }
    })
  );

  scoreboardCache.set(cacheKey, { data: strictFiltered, timestamp: Date.now() });
  return strictFiltered;
}
