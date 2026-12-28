// Paced access to ESPN. It is a free feed without a contract: too many requests and it answers 403.
// Requests allowed at once after a quiet moment, and then one every `everyMs`.
// The history tolerates much less: a few hundred requests in seconds got it refused on 2026-12-28.
const PACE = { core: { burst: 50, everyMs: 120 }, history: { burst: 10, everyMs: 250 } };
const PAUSE_MS = 15 * 60 * 1000;

/** core: list of matches and details. history: past matches. background: work nobody is waiting for. */
export type Lane = 'core' | 'history' | 'background';

/** ESPN asked us to slow down; nothing is requested until the pause is over. */
export class EspnPausedError extends Error {
  constructor() {
    super('ESPN is limiting requests; paused for 15 minutes');
  }
}

type Job = { url: string; lane: Lane; resolve: (v: any) => void; reject: (e: unknown) => void };
const queues: Record<Lane, Job[]> = { core: [], history: [], background: [] };
// Past matches pause apart from the list of the day, which is lighter and usually keeps working
const pausedUntil = { core: 0, history: 0 };
const groupOf = (lane: Lane): 'core' | 'history' => (lane === 'core' ? 'core' : 'history');

function pause(lane: Lane, retryAfter: string | null) {
  const group = groupOf(lane);
  pausedUntil[group] = Date.now() + Math.max(Number(retryAfter) * 1000 || 0, PAUSE_MS);
  console.error(`ESPN is limiting requests: "${group}" paused for 15 minutes`);
  const lanes: Lane[] = group === 'core' ? ['core'] : ['history', 'background'];
  for (const l of lanes) for (const job of queues[l].splice(0)) job.reject(new EspnPausedError());
}

async function request({ url, lane, resolve, reject }: Job) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) });
    if (res.status === 403 || res.status === 429) {
      pause(lane, res.headers.get('retry-after'));
      reject(new EspnPausedError());
    } else if (res.status === 400 || res.status === 404) resolve(null); // ESPN has nothing for this
    else if (!res.ok) reject(new Error(`ESPN ${res.status}: ${url}`));
    else resolve(await res.json());
  } catch (err) {
    reject(err);
  }
}

type Group = keyof typeof PACE;
const buckets: Record<Group, { tokens: number; lastRefill: number; isRunning: boolean }> = {
  core: { tokens: PACE.core.burst, lastRefill: Date.now(), isRunning: false },
  history: { tokens: PACE.history.burst, lastRefill: Date.now(), isRunning: false },
};

async function run(group: Group) {
  const bucket = buckets[group];
  const { burst, everyMs } = PACE[group];
  if (bucket.isRunning) return;
  bucket.isRunning = true;
  for (;;) {
    const refilled = Math.floor((Date.now() - bucket.lastRefill) / everyMs);
    bucket.tokens = Math.min(burst, bucket.tokens + refilled);
    bucket.lastRefill += refilled * everyMs;
    const waiting = group === 'core' ? queues.core : queues.history.length ? queues.history : queues.background;
    if (waiting.length === 0) break;
    if (bucket.tokens === 0) {
      await new Promise((resolve) => setTimeout(resolve, everyMs));
      continue;
    }
    bucket.tokens--;
    request(waiting.shift()!);
  }
  bucket.isRunning = false;
}

const fresh = new Map<string, { data: Promise<any | null>; timestamp: number }>();
const FRESH_MS = 20 * 1000;

/** The same answer for everybody who asks within a few seconds: the page, the live players and the alerts share it. */
export function espnFresh(url: string): Promise<any | null> {
  for (const [key, v] of fresh) if (Date.now() - v.timestamp >= FRESH_MS) fresh.delete(key);
  const known = fresh.get(url);
  if (known) return known.data;
  const data = espnJson(url);
  fresh.set(url, { data, timestamp: Date.now() });
  data.catch(() => fresh.delete(url));
  return data;
}

/** null when ESPN has nothing for that address. */
export function espnJson(url: string, lane: Lane = 'core'): Promise<any | null> {
  if (Date.now() < pausedUntil[groupOf(lane)]) return Promise.reject(new EspnPausedError());
  return new Promise((resolve, reject) => {
    queues[lane].push({ url, lane, resolve, reject });
    run(groupOf(lane));
  });
}
