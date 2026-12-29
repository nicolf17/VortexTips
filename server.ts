import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Must strictly run on port 3000 for AI Studio environment
const port = 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '1mb' }));

// Initialize Google GenAI client
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (apiKey) {
  ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

import { EspnPausedError, type Lane } from './server/espnClient.ts';
import { fetchRealMatches, fetchExactMatchStats, fetchMatchesOfDays } from './server/espnService.ts';
import { fetchPickHistory, rememberPicks } from './server/pickHistoryService.ts';
import { getTodayTabInfo, kickoffAt } from './src/utils/dateUtils.ts';
import { createReview } from './server/reviewService.ts';
import { accountRoutes } from './server/accountRoutes.ts';
import { fetchLiveMatch } from './server/liveService.ts';
import { fetchStandings } from './server/standingsService.ts';
import { fetchBasicMarkets, fetchMatchMarkets, fetchTrendOdds } from './server/marketsService.ts';
import { fetchLeagueReferees, fetchRecord, fetchTeamHistory } from './server/historyService.ts';
import { bestOfMatch, buildCandidates, isWorthShowing, neededPercent, percent } from './src/utils/trends.ts';
import { fetchNbaDayPicks, fetchNbaGameData, fetchNbaGames, fetchNbaRecord } from './server/nbaService.ts';
import { buildProps, buildVerdicts } from './src/utils/nba.ts';
import type { NbaAnalysis, NbaGameData } from './src/types/nba.ts';
import type { AiPick, DayPicks, MatchPicksResponse, MatchTrends, TrendCandidate } from './src/types/football.ts';

app.use(accountRoutes);

// Vercel's CDN keeps one copy of these answers for everybody, [seconds it is current, seconds it may still be shown
// while a new one is loaded]. Without it, every new function instance would start from nothing.
const SHARED: Record<string, [number, number]> = {
  '/api/football/real-matches': [10, 600],
  '/api/nba/games': [10, 600],
  '/api/football/day-markets': [300, 1800],
  '/api/football/day-trends': [600, 1800],
  '/api/nba/day-picks': [600, 1800],
  '/api/football/matches-of-days': [120, 1800],
  '/api/pick-history': [300, 1800],
};
app.use((req: Request, res: Response, next) => {
  const shared = SHARED[req.path];
  // "cdn" repeats the path in the query, so that two addresses rewritten to the same function never share a copy
  if (!shared || req.method !== 'GET' || req.query.cdn !== req.path.split('/').pop()) return next();
  const send = res.json.bind(res);
  res.json = (body: any) => {
    const [current, old] = shared;
    if (res.statusCode === 200 && !body?.failedDays?.length && !body?.isPartial) {
      // "t" asks for current data: no old copy
      res.set('Vercel-CDN-Cache-Control', `max-age=${current}${req.query.t ? '' : `, stale-while-revalidate=${old}`}`);
      res.set('Cache-Control', 'public, max-age=0, must-revalidate'); // browsers never show their own old copy
    }
    return send(body);
  };
  next();
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', hasAiKey: Boolean(apiKey) });
});

// Endpoint: matches of a day from the ESPN scoreboards
app.get('/api/football/real-matches', async (req: Request, res: Response) => {
  try {
    const dateQuery = typeof req.query.date === 'string' ? req.query.date : undefined;
    if (dateQuery && !isDate(dateQuery)) return res.status(400).json({ error: 'Invalid date' });
    const matches = await fetchRealMatches(dateQuery);
    res.json({
      success: true,
      count: matches.length,
      source: 'ESPN',
      timestamp: new Date().toISOString(),
      matches,
    });
  } catch (err: any) {
    console.error('Error fetching real matches:', err);
    res.status(500).json({ error: 'Failed to fetch real matches' });
  }
});

// Endpoint: Fetch exact boxscore stats, timeline events and lineups for a specific match
app.get('/api/football/match-summary', async (req: Request, res: Response) => {
  try {
    const leagueSlug = String(req.query.leagueSlug || '');
    const eventId = String(req.query.eventId || '');
    if (!isSlug(leagueSlug) || !isId(eventId)) {
      return res.status(400).json({ error: 'Invalid leagueSlug or eventId' });
    }
    const summary = await fetchExactMatchStats(leagueSlug, eventId);
    if (!summary) {
      return res.status(404).json({ error: 'Match summary not found' });
    }
    res.json({
      success: true,
      summary,
    });
  } catch (err: any) {
    console.error('Error fetching match summary:', err);
    res.status(500).json({ error: 'Failed to fetch match summary' });
  }
});

// Endpoint: lineups and every player's numbers right now, for several matches ("por.1:401885352,nba:401910207")
app.get('/api/live', async (req: Request, res: Response) => {
  const ids = String(req.query.ids || '').split(',');
  if (ids.length > 30 || !ids.every((i) => /^[a-z0-9._]+:\d+$/i.test(i))) return res.status(400).json({ error: 'Invalid ids' });
  const answers = await Promise.allSettled(ids.map((i) => fetchLiveMatch(...(i.split(':') as [string, string]))));
  const failed = answers.filter((a) => a.status === 'rejected');
  if (failed.length) console.error(`Live data: ${failed.length} of ${ids.length} not loaded:`, String((failed[0] as PromiseRejectedResult).reason));
  if (failed.length === ids.length) return res.status(502).json({ error: 'ESPN no responde. Se intenta de nuevo en un momento.' });
  res.json({ matches: answers.flatMap((a) => (a.status === 'fulfilled' && a.value ? [a.value] : [])) });
});

// Endpoint: matches of several days, for the search
app.get('/api/football/matches-of-days', async (req: Request, res: Response) => {
  const days = String(req.query.days || '').split(',');
  if (days.length > 10 || !days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) return res.status(400).json({ error: 'Invalid days' });
  try {
    res.json(await fetchMatchesOfDays(days));
  } catch (err) {
    console.error('Error fetching matches of days:', err);
    res.status(502).json({ error: 'Failed to fetch matches' });
  }
});

// Endpoint: league table
app.get('/api/football/standings', async (req: Request, res: Response) => {
  const leagueSlug = String(req.query.leagueSlug || '');
  if (!/^[a-z0-9._]+$/i.test(leagueSlug)) return res.status(400).json({ error: 'Invalid leagueSlug' });
  try {
    res.json({ groups: await fetchStandings(leagueSlug) });
  } catch (err) {
    console.error('Error fetching standings:', err);
    res.status(502).json({ error: 'Failed to fetch standings' });
  }
});

// Endpoint: every extra market of one match
app.get('/api/football/match-markets', async (req: Request, res: Response) => {
  const [leagueSlug, eventId, homeId, awayId] = ['leagueSlug', 'eventId', 'homeId', 'awayId'].map((k) =>
    String(req.query[k] || '')
  );
  if (!/^[a-z0-9._]+$/i.test(leagueSlug) || !/^\d+$/.test(eventId)) {
    return res.status(400).json({ error: 'Invalid leagueSlug or eventId' });
  }
  try {
    res.json({ markets: await fetchMatchMarkets(leagueSlug, eventId, homeId, awayId) });
  } catch (err) {
    console.error('Error fetching match markets:', err);
    res.status(502).json({ error: 'Failed to fetch match markets' });
  }
});

// Endpoint: both teams to score and corners for the upcoming matches of a day
const MAX_DAY_MARKETS = 24;
app.get('/api/football/day-markets', async (req: Request, res: Response) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Invalid date' });
  try {
    const queue = (await fetchRealMatches(date))
      .filter((m) => m.status === 'SCHEDULED' && m.odds.hasRealOdds)
      .slice(0, MAX_DAY_MARKETS);
    const markets: Record<string, unknown> = {};
    // Four at a time, to be gentle with ESPN
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let m = queue.shift(); m; m = queue.shift()) {
          try {
            const found = await fetchBasicMarkets(m.leagueSlug, m.id);
            if (found) markets[m.id] = found;
          } catch (err) {
            console.error(`Markets for ${m.id} not loaded:`, String(err));
          }
        }
      })
    );
    res.json({ markets });
  } catch (err) {
    console.error('Error fetching day markets:', err);
    res.status(502).json({ error: 'Failed to fetch day markets' });
  }
});

// ---- Trends: recent matches of both teams ----
const isSlug = (s: string) => /^[a-z0-9._]+$/i.test(s) && !s.includes('..');
const isId = (s: string) => /^\d+$/.test(s);
const PAUSED = 'ESPN limitó las consultas del historial. Inténtalo en unos 15 minutos.';
const sendFailure = (res: Response, err: unknown) =>
  res.status(err instanceof EspnPausedError ? 503 : 502).json({ error: err instanceof EspnPausedError ? PAUSED : 'No se pudieron cargar los datos.' });

async function loadTrends(
  leagueSlug: string, eventId: string, homeId: string, awayId: string, withOdds: boolean, lane: Lane = 'history'
): Promise<MatchTrends> {
  const [home, away, odds] = await Promise.all([
    fetchTeamHistory(leagueSlug, homeId, awayId, eventId, lane),
    fetchTeamHistory(leagueSlug, awayId, homeId, eventId, lane),
    withOdds
      ? fetchTrendOdds(leagueSlug, eventId, homeId, awayId).catch((err) => {
          if (lane === 'background') throw err; // without its odds a match would look like one without picks
          console.error(`Odds for ${eventId} not loaded:`, String(err));
          return null;
        })
      : null,
  ]);
  return { home, away, odds };
}

app.get('/api/football/match-trends', async (req: Request, res: Response) => {
  const [leagueSlug, eventId, homeId, awayId] = ['leagueSlug', 'eventId', 'homeId', 'awayId'].map((k) =>
    String(req.query[k] || '')
  );
  if (!isSlug(leagueSlug) || ![eventId, homeId, awayId].every(isId)) return res.status(400).json({ error: 'Invalid match' });
  try {
    res.json(await loadTrends(leagueSlug, eventId, homeId, awayId, req.query.odds === '1'));
  } catch (err) {
    console.error('Error fetching trends:', err);
    sendFailure(res, err);
  }
});

// Endpoint: strongest trends of the upcoming matches of a day
const MAX_DAY_TRENDS = 20;
const TOP_LEAGUES = ['UCL', 'COL', 'EPL', 'ESP', 'ITA', 'GER', 'FRA', 'LIB', 'POR', 'BRA', 'ARG', 'LMX'];
type DayMatch = Awaited<ReturnType<typeof fetchRealMatches>>[number];
const reviewDay = createReview('Trends', async (m: DayMatch) => {
  const best = bestOfMatch(
    m.id, await loadTrends(m.leagueSlug, m.id, m.homeTeam.id, m.awayTeam.id, true, 'background'), m.odds, m.homeTeam.name, m.awayTeam.name, m.awayTeam.id
  );
  await rememberPicks({
    matchId: m.id, sport: 'football', leagueSlug: m.leagueSlug, league: m.league, homeName: m.homeTeam.name, awayName: m.awayTeam.name, dateKey: m.dateKey,
    startsAt: kickoffAt(m.dateKey, m.startTime) ?? 0,
  }, best);
  return best;
});

async function loadDayTrends(date: string): Promise<DayPicks> {
  const rank = (code: string) => (TOP_LEAGUES.includes(code) ? TOP_LEAGUES.indexOf(code) : 99);
  const upcoming = (await fetchRealMatches(date)).filter((m) => m.status === 'SCHEDULED');
  const chosen = upcoming
    .filter((m) => m.odds.hasRealOdds)
    .sort((a, b) => rank(a.leagueCode) - rank(b.leagueCode))
    .slice(0, MAX_DAY_TRENDS);
  const { results, isPartial } = await reviewDay(date, chosen);
  const found = results.filter((r) => r !== null);
  return {
    value: found.map((f) => f.value).sort((a, b) => b.ev - a.ev),
    likely: found.flatMap((f) => (f.likely ? [f.likely] : [])).sort((a, b) => b.estimate - a.estimate),
    reviewed: results.length,
    upcoming: upcoming.length,
    isPartial,
  };
}

app.get('/api/football/day-trends', async (req: Request, res: Response) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Invalid date' });
  try {
    res.json(await loadDayTrends(date));
  } catch (err) {
    console.error('Error fetching day trends:', err);
    sendFailure(res, err);
  }
});

// Endpoint: a finished match, used to settle saved picks (null while it is not over)
app.get('/api/football/match-record', async (req: Request, res: Response) => {
  const [leagueSlug, eventId] = [String(req.query.leagueSlug || ''), String(req.query.eventId || '')];
  if (!isSlug(leagueSlug) || !isId(eventId)) return res.status(400).json({ error: 'Invalid match' });
  try {
    res.json({ record: await fetchRecord(leagueSlug, eventId) });
  } catch (err) {
    console.error('Error fetching match record:', err);
    sendFailure(res, err);
  }
});

// Endpoint: cards and fouls per referee of a league
app.get('/api/football/referees', async (req: Request, res: Response) => {
  const leagueSlug = String(req.query.leagueSlug || '');
  if (!isSlug(leagueSlug)) return res.status(400).json({ error: 'Invalid leagueSlug' });
  try {
    res.json(await fetchLeagueReferees(leagueSlug));
  } catch (err) {
    console.error('Error fetching referees:', err);
    sendFailure(res, err);
  }
});

// ---- NBA ----
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

app.get('/api/nba/games', async (req: Request, res: Response) => {
  const date = String(req.query.date || '');
  if (!isDate(date)) return res.status(400).json({ error: 'Invalid date' });
  try {
    res.json({ games: await fetchNbaGames(date), timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('Error fetching NBA games:', err);
    sendFailure(res, err);
  }
});

app.get('/api/nba/day-picks', async (req: Request, res: Response) => {
  const date = String(req.query.date || '');
  if (!isDate(date)) return res.status(400).json({ error: 'Invalid date' });
  try {
    res.json(await fetchNbaDayPicks(date));
  } catch (err) {
    console.error('Error fetching NBA picks of the day:', err);
    sendFailure(res, err);
  }
});

app.get('/api/nba/game-data', async (req: Request, res: Response) => {
  const [date, eventId] = [String(req.query.date || ''), String(req.query.eventId || '')];
  if (!isDate(date) || !isId(eventId)) return res.status(400).json({ error: 'Invalid game' });
  try {
    const data = await fetchNbaGameData(date, eventId);
    if (!data) return res.status(404).json({ error: 'ESPN no publica este partido.' });
    res.json(data);
  } catch (err) {
    console.error('Error fetching NBA game:', err);
    sendFailure(res, err);
  }
});

// Used to settle saved picks (null while the game is not over)
app.get('/api/nba/record', async (req: Request, res: Response) => {
  const eventId = String(req.query.eventId || '');
  if (!isId(eventId)) return res.status(400).json({ error: 'Invalid game' });
  try {
    res.json({ record: await fetchNbaRecord(eventId) });
  } catch (err) {
    console.error('Error fetching NBA record:', err);
    sendFailure(res, err);
  }
});

// ---- History of the app's picks ----
app.get('/api/pick-history', async (_req: Request, res: Response) => {
  try {
    res.json(await fetchPickHistory());
  } catch (err) {
    console.error('Error fetching the pick history:', err);
    sendFailure(res, err);
  }
});

// Vercel calls this every morning (vercel.json), so that the days nobody opens the app count too
const DAILY_MS = 35 * 1000; // leaves time for the results within the 60 seconds of the function
app.get('/api/pick-history/daily', async (req: Request, res: Response) => {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Unauthorized' });
  const until = Date.now() + DAILY_MS;
  const today = getTodayTabInfo().dateKey;
  const review = async (load: () => Promise<{ reviewed: number; isPartial?: boolean }>) => {
    try {
      let answer = await load();
      while (answer.isPartial && Date.now() < until) answer = await load();
      return answer.reviewed;
    } catch (err) {
      console.error('Daily review failed:', err);
      return null;
    }
  };
  const [football, nba] = await Promise.all([review(() => loadDayTrends(today)), review(() => fetchNbaDayPicks(today))]);
  const history = await fetchPickHistory().catch((err) => void console.error('Daily results failed:', err));
  res.set('Cache-Control', 'no-store').json({ football, nba, pending: history ? history.summaries.value.all.pending : null });
});

// ---- AI endpoints ----
// The model only receives published data; missing values are sent as "No disponible".
const NOT_AVAILABLE = 'No disponible';
const show = (v: unknown): string =>
  v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
    ? NOT_AVAILABLE
    : Array.isArray(v)
      ? v.join('-')
      : String(v);

const DATA_RULES =
  'Usa únicamente los datos entregados. No inventes xG, lesiones, estadísticas, cuotas ni probabilidades. ' +
  'Si falta un dato, escribe "No disponible". Las probabilidades implícitas son la opinión de la casa de apuestas, ' +
  'no una ventaja: no afirmes que hay valor esperado positivo ni ganancias seguras. Escribe en español neutro.';

function describeMatch(m: any): string {
  const h2h = Array.isArray(m.h2h)
    ? m.h2h.map((g: any) => `${g.date}: ${g.home} ${g.score} ${g.away}`).join('; ')
    : '';
  const p = m.impliedProbabilities;
  return `PARTIDO: ${show(m.homeTeam)} vs ${show(m.awayTeam)} (${show(m.league)})
Estado: ${show(m.status)}
Cuotas (${show(m.odds?.provider)}): 1: ${show(m.odds?.home)} | X: ${show(m.odds?.draw)} | 2: ${show(m.odds?.away)}
Línea de goles ${show(m.odds?.totalLine)}: más ${show(m.odds?.totalOver)} | menos ${show(m.odds?.totalUnder)}
Ambos anotan: sí ${show(m.odds?.bttsYes)} | no ${show(m.odds?.bttsNo)}
Córners (línea: más / menos): ${show((m.odds?.corners || []).map((c: any) => `${c.line}: ${c.over} / ${c.under}`).join('; '))}
Probabilidad implícita sin margen: ${p ? `${p.home}% / ${p.draw}% / ${p.away}%` : NOT_AVAILABLE}
Forma local (más reciente primero): ${show(m.homeForm)}
Forma visitante (más reciente primero): ${show(m.awayForm)}
Enfrentamientos previos: ${show(h2h)}
Árbitro: ${show(m.referee)}`;
}

// Tried in order: when one is saturated the next usually answers
const AI_MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

async function askModel(prompt: string, asJson = false): Promise<{ text: string | null; warning?: string }> {
  if (!ai) return { text: null, warning: 'Falta configurar la clave de Gemini en el servidor.' };
  let status = 0;
  // Choosing from a list needs less reasoning, and there the lighter models answer much sooner
  const models = asJson ? [...AI_MODELS].reverse() : AI_MODELS;
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: { systemInstruction: DATA_RULES, temperature: 0.4,
          ...(asJson && { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          httpOptions: { timeout: asJson ? 20000 : 30000 },
        },
      });
      if (response.text) return { text: response.text };
    } catch (error: any) {
      status = error?.status || 0;
      console.error(`Gemini ${model} failed (${status || 'no status'}):`, String(error?.message || error).slice(0, 200));
      if (status === 400 || status === 401 || status === 403) break; // key or request problem: another model will not help
    }
  }
  const warning =
    status === 429
      ? 'Se alcanzó el límite de uso de Gemini. Inténtalo más tarde.'
      : status === 400 || status === 401 || status === 403
        ? 'Gemini rechazó la solicitud. Revisa la clave configurada.'
        : 'Gemini está saturado en este momento. Inténtalo en unos minutos.';
  return { text: null, warning };
}

app.post('/api/gemini/analyze-match', async (req: Request, res: Response) => {
  const { match, queryType = 'general' } = req.body || {};
  if (!match) {
    return res.status(400).json({ error: 'Faltan los datos del partido para el análisis.' });
  }
  const { text, warning } = await askModel(`Analiza este partido de fútbol. Enfoque: ${queryType}.

${describeMatch(match)}

Entrega en markdown, breve: 1) lectura de la forma y los enfrentamientos previos, 2) qué indican las cuotas, 3) datos que faltan y riesgos. Empieza directamente, sin saludo ni presentación.`);
  res.json({ analysis: text || `Análisis con IA: ${NOT_AVAILABLE}.`, isGeneratedByAI: Boolean(text), warning });
});

const describeCandidate = (c: TrendCandidate): string =>
  `${c.id}: ${c.label} | se cumplió en ${c.hits} de ${c.games} partidos (${percent(c)}%) | ` +
  c.parts.map((p) => `${p.label}: ${p.hits} de ${p.games}`).join('; ') +
  ` | promedio ${c.average} | cuota ${c.odd ? `${c.odd}, necesita ${neededPercent(c.odd)}%` : NOT_AVAILABLE}`;

/** Written from the counted data, not by the model: it can compare two teams the wrong way round. */
function explain(c: TrendCandidate): AiPick {
  const hitRate = percent(c);
  const needed = c.odd ? neededPercent(c.odd) : null;
  const margin = needed === null || hitRate === null ? null : hitRate - needed;
  const reason =
    `Promedio de ${c.average}` +
    (margin !== null && margin > 0 ? `; se cumplió ${margin} puntos por encima de lo que pide la cuota.` : '.');
  const risks: string[] = [];
  const sorted = [...c.parts].filter((p) => p.games > 0).sort((a, b) => a.hits / a.games - b.hits / b.games);
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  if (low && high && high.hits / high.games - low.hits / low.games >= 0.2) {
    risks.push(`con ${low.label} se cumplió menos (${low.hits} de ${low.games}) que con ${high.label} (${high.hits} de ${high.games})`);
  }
  if (c.games < 10) risks.push(`son pocos partidos (${c.games})`);
  if (margin !== null && margin < 10) risks.push('el margen sobre la cuota es pequeño');
  return { candidate: c, reason, risk: risks.length > 0 ? `${risks.join('; ')}.` : '' };
}

// The app asks for these picks every time a match is opened, so each answer is reused for a while
const PICKS_CACHE_MS = 30 * 60 * 1000;
const picksCache = new Map<string, { data: MatchPicksResponse; timestamp: number }>();

// Endpoint: the model only chooses among markets counted here, so every figure shown is ours
app.post('/api/gemini/match-picks', async (req: Request, res: Response) => {
  const { leagueSlug = '', eventId = '', homeId = '', awayId = '', homeName, awayName, odds = {} } = req.body || {};
  if (!isSlug(String(leagueSlug)) || ![eventId, homeId, awayId].every((v) => isId(String(v)))) {
    return res.status(400).json({ error: 'Invalid match' });
  }
  // The names and odds come from the visitor, so an answer is only reused for the same ones
  const cacheKey = JSON.stringify([eventId, homeId, awayId, homeName, awayName, odds]);
  const cached = picksCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < PICKS_CACHE_MS) return res.json(cached.data);
  try {
    const trends = await loadTrends(leagueSlug, eventId, homeId, awayId, true);
    const all = buildCandidates(trends, odds, String(homeName), String(awayName));
    const candidates = all.filter(isWorthShowing).slice(0, 12);
    if (candidates.length === 0) {
      return res.json({ picks: [], isGeneratedByAI: false, warning: 'Ningún mercado de este partido tiene un historial claro a favor.' });
    }
    const { text, warning } = await askModel(
      `Partido: ${homeName} vs ${awayName}. Elige de 2 a 4 selecciones de esta lista, las mejor respaldadas y que no dependan todas de lo mismo:

${candidates.map(describeCandidate).join('\n')}

Responde solo JSON con los identificadores elegidos, del mejor al peor: ["c1","c2"].`,
      true
    );
    let picks: AiPick[] = [];
    try {
      const chosen = JSON.parse(text || '[]');
      picks = (Array.isArray(chosen) ? chosen : []).slice(0, 4).flatMap((p: any) => {
        const candidate = candidates.find((c) => c.id === (p?.id ?? p));
        return candidate ? [explain(candidate)] : [];
      });
    } catch {
      console.error('Gemini picks were not valid JSON');
    }
    if (picks.length > 0) {
      const data: MatchPicksResponse = { picks, isGeneratedByAI: true };
      picksCache.set(cacheKey, { data, timestamp: Date.now() });
      return res.json(data);
    }
    res.json({
      picks: candidates.slice(0, 3).map(explain),
      isGeneratedByAI: false,
      warning: `${warning || 'La IA no dio una respuesta válida.'} Se muestran las tendencias más fuertes según el historial.`,
    });
  } catch (err) {
    console.error('Error in match-picks:', err);
    sendFailure(res, err);
  }
});

const describeNba = (data: NbaGameData): string => {
  const out = (teamId: string) =>
    data.injuries === null
      ? NOT_AVAILABLE
      : data.injuries.filter((i) => i.teamId === teamId).map((i) => `${i.name} (${i.isOut ? 'baja' : 'en duda'})`).join(', ') || 'ninguno';
  return [
    ...buildVerdicts(data).map(
      (v) => `"${v.id}" (${v.title}). Opciones: ${v.options.map((o) => `"${o.id}" = ${o.label}, cuota ${show(o.odd)}`).join('; ')}
${v.facts.map((f) => `- ${f.text}`).join('\n')}`
    ),
    `Lesionados de ${data.game.home.name}: ${out(data.game.home.id)}`,
    `Lesionados de ${data.game.away.name}: ${out(data.game.away.id)}`,
  ].join('\n\n');
};

// Endpoint: the model decides winner, handicap, total and players; the figures and sentences are counted here
const nbaCache = new Map<string, { data: NbaAnalysis; timestamp: number }>();
app.post('/api/gemini/nba-analysis', async (req: Request, res: Response) => {
  const [date, eventId] = [String(req.body?.date || ''), String(req.body?.eventId || '')];
  if (!isDate(date) || !isId(eventId)) return res.status(400).json({ error: 'Invalid game' });
  const cached = nbaCache.get(eventId);
  if (cached && Date.now() - cached.timestamp < PICKS_CACHE_MS) return res.json(cached.data);
  try {
    const data = await fetchNbaGameData(date, eventId);
    if (!data) return res.status(404).json({ error: 'ESPN no publica este partido.' });
    const verdicts = buildVerdicts(data);
    const props = buildProps(data);
    if (verdicts.length === 0) {
      return res.json({ choices: {}, props: [], isGeneratedByAI: false, warning: 'No hay partidos anteriores para analizar.' });
    }
    const { text, warning } = await askModel(
      `Partido de NBA: ${data.game.away.fullName} en casa de ${data.game.home.fullName}. Decide cada mercado con estos datos, teniendo en cuenta los lesionados.

${describeNba(data)}

Jugadores (elige de 2 a 4, sin repetir la misma idea; lista vacía si ninguno convence):
${props.map((c) => `${c.id}: ${c.label} (${c.team}) | se cumplió en ${c.hits} de ${c.games} | promedio ${c.average} | cuota ${c.odd}${c.risk ? ` | en contra: ${c.risk}` : ''}`).join('\n') || 'ninguno'}

Responde solo JSON: {${verdicts.map((v) => `"${v.id}":"${v.options.map((o) => o.id).join('|')}"`).join(',')},"props":["id","id"]}`,
      true
    );
    let answer: any = null;
    try {
      answer = JSON.parse(text || 'null');
    } catch {
      console.error('Gemini NBA answer was not valid JSON');
    }
    const choices: NbaAnalysis['choices'] = {};
    for (const v of verdicts) {
      const chosen = v.options.find((o) => o.id === answer?.[v.id]);
      if (chosen) choices[v.id] = chosen.id;
    }
    if (Object.keys(choices).length === verdicts.length) {
      const ids: unknown[] = Array.isArray(answer.props) ? answer.props : [];
      const result: NbaAnalysis = { choices, props: props.filter((c) => ids.includes(c.id)).slice(0, 4), isGeneratedByAI: true };
      nbaCache.set(eventId, { data: result, timestamp: Date.now() });
      return res.json(result);
    }
    res.json({ choices: {}, props: [], isGeneratedByAI: false, warning: `${warning || 'La IA no dio una respuesta válida.'} Se muestra lo que indica el historial.` });
  } catch (err) {
    console.error('Error in nba-analysis:', err);
    sendFailure(res, err);
  }
});

// Development with Vite vs Production
async function setupServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`VortexTips server running on http://0.0.0.0:${port} [${isProduction ? 'PROD' : 'DEV'}]`);
  });
}

export default app;

// On Vercel the app runs as a function (api/index.js) and the CDN serves dist
if (!process.env.VERCEL) setupServer().catch((err) => {
  console.error('Failed to start server:', err);
});
