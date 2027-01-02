// Temporary check: does OddsPapi's free plan carry Betano, with corners and player markets? To be deleted after reading the answer.
// It runs once: the answer is stored, so that opening the address again never spends the monthly requests.
import { redis } from './store.ts';

const KEY = 'check:oddspapi:1';
const KEEP = 7 * 24 * 3600;
const BOOKS = ['betano', 'draftkings'];

/** The key travels in the address, so errors only ever say the path and the service's own code. */
async function ask(path: string, params: Record<string, string> = {}): Promise<any> {
  const query = new URLSearchParams({ ...params, apiKey: process.env.ODDSPAPI_KEY!.trim() });
  let res: Response;
  try {
    res = await fetch(`https://api.oddspapi.io/v4/${path}?${query}`, { signal: AbortSignal.timeout(20000) });
  } catch {
    throw new Error(`${path}: no answer`);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(`${path}: ${res.status} ${body?.error?.code || ''}`);
  return body;
}

function readPrices(odds: any, names: Map<number, any>) {
  return Object.fromEntries(BOOKS.map((book) => {
    const prices: string[] = [];
    for (const [id, market] of Object.entries<any>(odds.bookmakerOdds?.[book]?.markets || {})) {
      const known = names.get(Number(id));
      for (const [outcomeId, outcome] of Object.entries<any>(market.outcomes || {})) {
        const side = known?.outcomes?.find((o: any) => o.outcomeId === Number(outcomeId))?.outcomeName;
        for (const p of Object.values<any>(outcome.players || {})) {
          if (p.active) prices.push([known?.marketName || id, known?.period, known?.handicap, side, p.playerName, p.price].map((x) => x ?? '').join('|'));
        }
      }
    }
    return [book, prices];
  }));
}

async function check() {
  const report: any = { at: new Date().toISOString(), errors: [] };
  const attempt = async <T>(load: () => Promise<T>): Promise<T | null> => {
    try {
      return await load();
    } catch (err: any) {
      report.errors.push(err.message);
      return null;
    }
  };

  const account = await attempt(() => ask('account')); // free
  if (!account) return report;
  const plan = account.subscriptions?.find((s: any) => s.subscription_id === account.current_subscription_id) || account.subscriptions?.[0];
  const books = Object.entries<any>(plan?.bookmakers || {});
  report.plan = {
    limit: plan?.request_limit,
    used: plan?.request_count,
    sports: plan?.sport_ids,
    books: books.length,
    wanted: Object.fromEntries(books.filter(([slug]) => /betano|betplay|rushbet|draftkings|pinnacle/.test(slug))),
  };

  const markets = await attempt(() => ask('markets'));
  const names = new Map<number, any>((markets || []).map((m: any) => [m.marketId, m]));
  const range = { from: new Date().toISOString(), to: new Date(Date.now() + 47 * 3600 * 1000).toISOString() };
  for (const [sport, sportId, league] of [['football', '10', 'premier-league'], ['nba', '11', 'nba']]) {
    const fixtures: any[] | null = await attempt(() => ask('fixtures', { sportId, ...range, statusId: '0', hasOdds: 'true', bookmakers: 'betano' }));
    await new Promise((r) => setTimeout(r, 600)); // their limit: one call each half second
    if (!fixtures) continue;
    const match = fixtures.find((f) => f.tournamentSlug === league) || (sport === 'football' ? fixtures[0] : undefined);
    report[sport] = { matches: fixtures.length, leagues: [...new Set(fixtures.map((f) => `${f.categorySlug}/${f.tournamentSlug}`))] };
    if (!match) continue;
    const odds = await attempt(() => ask('odds', { fixtureId: match.fixtureId, bookmakers: BOOKS.join(',') }));
    if (odds) Object.assign(report[sport], { match: `${match.participant1Name} - ${match.participant2Name}`, start: match.startTime, prices: readPrices(odds, names) });
  }
  return report;
}

export async function checkOdds(): Promise<any> {
  if (!process.env.ODDSPAPI_KEY) return { status: 'no key' };
  const [taken, saved] = await redis(['SET', KEY, '"running"', 'NX', 'EX', KEEP], ['GET', KEY]);
  if (!taken) return JSON.parse(saved);
  const report = await check();
  await redis(['SET', KEY, JSON.stringify(report), 'EX', KEEP]);
  return report;
}
