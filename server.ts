import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Must strictly run on port 3000 for AI Studio environment
const port = 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json());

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

import { fetchRealMatches, fetchExactMatchStats } from './server/espnService.ts';
import { buildVerifiedMatchDossier } from './server/dossierService.ts';

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', hasAiKey: Boolean(apiKey) });
});

// Endpoint: Fetch matches from the ESPN scoreboards
app.get('/api/football/real-matches', async (req: Request, res: Response) => {
  try {
    const dateQuery = typeof req.query.date === 'string' ? req.query.date : undefined;
    const matches = await fetchRealMatches(dateQuery);
    res.json({
      success: true,
      count: matches.length,
      source: 'ESPN Scoreboards',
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
    if (!leagueSlug || !eventId) {
      return res.status(400).json({ error: 'Missing leagueSlug or eventId parameter' });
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

// Endpoint: Verified match dossier (form, standings, H2H, referee, absences, internal model)
app.get('/api/football/match-dossier', async (req: Request, res: Response) => {
  try {
    const leagueSlug = String(req.query.leagueSlug || '');
    const eventId = String(req.query.eventId || '');
    if (!leagueSlug || !eventId) {
      return res.status(400).json({ error: 'Missing leagueSlug or eventId parameter' });
    }
    const dossier = await buildVerifiedMatchDossier({ leagueSlug, eventId });
    if (!dossier) {
      return res.status(404).json({ error: 'Match dossier could not be verified' });
    }
    res.json({ success: true, dossier });
  } catch (err: any) {
    console.error('Error building match dossier:', err);
    res.status(500).json({ error: 'Failed to build verified match dossier' });
  }
});

// Endpoint: Deep Match Tactical & Betting Analysis
app.post('/api/gemini/analyze-match', async (req: Request, res: Response) => {
  try {
    const { match, queryType = 'general' } = req.body;

    if (!match) {
      return res.status(400).json({ error: 'Faltan los datos del partido para el análisis.' });
    }

    if (!ai) {
      return res.json({
        analysis: generateHeuristicAnalysis(match, queryType),
        isGeneratedByAI: false,
      });
    }

    const prompt = `
Eres un analista de datos deportivos riguroso. NO inventes ni asumas ningún dato, estadística, lesión, árbitro o historial que no aparezca abajo. Si un dato dice "No disponible", indícalo así.

PARTIDO: ${match.homeTeam} vs ${match.awayTeam}
COMPETICIÓN: ${match.league}
ESTADO: ${match.status ?? 'No disponible'}
CUOTAS CONSULTADAS (${match.odds?.provider ?? 'sin fuente'}):
- 1 (Local): ${match.odds?.home ?? 'No disponible'}
- X (Empate): ${match.odds?.draw ?? 'No disponible'}
- 2 (Visitante): ${match.odds?.away ?? 'No disponible'}
- Más de 2.5 Goles: ${match.odds?.over25 ?? 'No disponible'}

ENFOQUE SOLICITADO: ${queryType}

Responde en español con markdown limpio, separando los datos consultados de tu interpretación y señalando lo que falte como no disponible.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction: 'Eres GolMetrics AI, el sistema de análisis predictivo y valor matemático de apuestas de fútbol más avanzado. Redactas en español neutro, con estilo analítico y preciso.',
        temperature: 0.4,
      },
    });

    const analysisText = response.text || 'No se pudo generar el análisis en este momento.';
    res.json({
      analysis: analysisText,
      isGeneratedByAI: true,
    });
  } catch (error: any) {
    console.error('Error generating AI match analysis:', error);
    const fallback = generateHeuristicAnalysis(req.body?.match, req.body?.queryType);
    res.json({
      analysis: fallback,
      isGeneratedByAI: false,
      warning: 'Gemini no está disponible temporalmente.',
    });
  }
});

// Endpoint: AI Smart Parlay Generator
app.post('/api/gemini/smart-parlay', async (req: Request, res: Response) => {
  try {
    const { riskLevel = 'moderado', targetOdds = 3.5, matches = [] } = req.body;

    if (!ai) {
      return res.json({
        recommendation: generateHeuristicParlay(),
        isGeneratedByAI: false,
      });
    }

    const matchesSummary = matches.slice(0, 6).map((m: any, i: number) => `
[${i + 1}] ${m.homeTeam} vs ${m.awayTeam} (${m.league})
Cuotas: 1: ${m.odds?.home ?? 'N/D'} | X: ${m.odds?.draw ?? 'N/D'} | 2: ${m.odds?.away ?? 'N/D'} | +2.5: ${m.odds?.over25 ?? 'N/D'}
`).join('\n');

    const prompt = `
Actúa como un estratega algorítmico de apuestas combinadas (Parlays / Acumuladas) de fútbol.
Diseña la mejor apuesta combinada con los siguientes parámetros:
- Nivel de Riesgo: ${riskLevel.toUpperCase()} (conservador = 2-3 selecciones muy sólidas prob > 70%; moderado = 3-4 selecciones con balance cuota/prob; agresivo = alto valor cuotas > 2.00 con EV positivo).
- Cuota Objetivo Combinada: Aprox ${targetOdds}x
- Partidos Disponibles:
${matchesSummary}

Usa solo las cuotas listadas: no inventes cuotas, estadísticas ni mercados. Si no alcanzan para una combinada, dilo.

Entrega:
1. Nombre de la Estrategia (Ej. "Combinada de Alta Probabilidad", "Cazador de Valor XG")
2. Lista de las 2 a 4 selecciones elegidas (Partido, Mercado específico, Cuota individual, Breve argumento matemático).
3. Cuota total combinada estimada y Probabilidad conjunta calculada.
4. Veredicto del Algoritmo y Gestión de Stake recomendada (e.g. 1-2 unidades).

Sé muy estructurado, directo y utiliza viñetas.
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction: 'Eres el motor de combinadas inteligentes de GolMetrics AI. Priorizas siempre el valor esperado (EV positivo) y la gestión de riesgo.',
        temperature: 0.4,
      },
    });

    res.json({
      recommendation: response.text,
      isGeneratedByAI: true,
    });
  } catch (err: any) {
    console.error('Error in smart-parlay:', err);
    res.json({
      recommendation: generateHeuristicParlay(),
      isGeneratedByAI: false,
    });
  }
});

// Without the AI there is no analysis to offer: report only the data received
function generateHeuristicAnalysis(match: any, _queryType?: string): string {
  if (!match) return 'No se recibieron datos suficientes del partido.';
  const odds = match.odds
    ? `Cuotas (${match.odds.provider}): local ${match.odds.home} | empate ${match.odds.draw} | visitante ${match.odds.away}.`
    : 'Cuotas no disponibles.';
  return `### ${match.homeTeam} vs ${match.awayTeam}\n\nAnálisis con IA no disponible en este momento. ${odds}`;
}

function generateHeuristicParlay(): string {
  return 'La combinada con IA no está disponible en este momento.';
}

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

setupServer().catch((err) => {
  console.error('Failed to start server:', err);
});
