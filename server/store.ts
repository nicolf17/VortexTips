// Upstash Redis over HTTP. Without its variables the app works as before: everything stays in the browser.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const hasStore = Boolean(URL_ && TOKEN);

type Command = (string | number)[];

/** Runs several commands in order and returns their results. */
export async function redis(...commands: Command[]): Promise<any[]> {
  if (!hasStore) throw new Error('No database configured');
  if (commands.length === 0) return [];
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Database answered ${res.status}`);
  const answers: { result?: any; error?: string }[] = await res.json();
  const failed = answers.find((a) => a.error);
  if (failed) throw new Error(`Database: ${failed.error}`);
  return answers.map((a) => a.result);
}

/** HGETALL answers a flat list: field, value, field, value. */
export function toEntries(flat: string[] | null): [string, any][] {
  const entries: [string, any][] = [];
  for (let i = 0; i + 1 < (flat?.length || 0); i += 2) {
    try {
      entries.push([flat![i], JSON.parse(flat![i + 1])]);
    } catch {
      console.error('Unreadable stored value:', flat![i]);
    }
  }
  return entries;
}

const known = new Map<string, any>();
/** A value made once and shared by every instance of the server from then on. */
export async function once<T>(key: string, make: () => T): Promise<T> {
  if (known.has(key)) return known.get(key);
  const [, saved] = await redis(['SET', key, JSON.stringify(make()), 'NX'], ['GET', key]);
  const value = JSON.parse(saved);
  known.set(key, value);
  return value;
}
