// The review of a day needs hundreds of finished matches. It is done match by match: each request answers with what is
// ready, so the first picks show in seconds, and the next one goes on from there.
import { EspnPausedError } from './espnClient.ts';
import { readTable, writeRow } from './sharedCache.ts';

const FRESH_MS = 10 * 60 * 1000;
const KEEP_MS = 2 * 3600 * 1000;
const WAIT_MS = 6000;
const WORKERS = 2; // few at a time, so that the first ones are finished soon
const MAX_TRIES = 2;

interface Entry<R> {
  result?: R;
  at: number;
  tries: number;
}

export interface Review<R> {
  results: R[];
  /** There are matches left: ask again. */
  isPartial: boolean;
  /** When the oldest of these results was made. null without results. */
  updatedAt: number | null;
}

/**
 * `review` looks at one match; its answer is kept for ten minutes, and shown while a newer one is on its way.
 * Answers are shared through the database, so an instance that has just started already has them.
 */
export function createReview<T extends { id: string }, R>(name: string, review: (item: T, date: string) => Promise<R>) {
  const entries = new Map<string, Entry<R>>();
  const running = new Map<string, Promise<void>>();
  const isFresh = (e: Entry<R> | undefined) => Boolean(e) && Date.now() - e!.at < FRESH_MS;

  return async (date: string, items: T[]): Promise<Review<R>> => {
    const table = `review:${name}:${date}`;
    for (const [id, e] of entries) if (Date.now() - e.at > KEEP_MS) entries.delete(id);
    const isDue = ({ id }: T) => {
      const e = entries.get(id);
      return !isFresh(e) || (e!.result === undefined && e!.tries < MAX_TRIES);
    };
    if (!running.has(date) && items.some(isDue)) {
      for (const [id, saved] of await readTable<Entry<R>>(table)) {
        if (saved.at > (entries.get(id)?.at ?? 0) && Date.now() - saved.at < KEEP_MS) entries.set(id, saved);
      }
    }
    let failure: unknown = null;
    let isJustStarted = false;
    if (!running.has(date) && items.some(isDue)) {
      isJustStarted = true;
      const queue = items.filter(isDue);
      const work = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const before = entries.get(item.id);
          try {
            const entry = { result: await review(item, date), at: Date.now(), tries: 0 };
            entries.set(item.id, entry);
            await writeRow(table, item.id, entry, KEEP_MS / 1000);
          } catch (err) {
            console.error(`${name} of ${item.id} not loaded:`, String(err));
            failure = err;
            if (err instanceof EspnPausedError) queue.length = 0;
            entries.set(item.id, { result: before?.result, at: Date.now(), tries: isFresh(before) ? before!.tries + 1 : 1 });
          }
        }
      };
      running.set(date, Promise.all(Array.from({ length: WORKERS }, work)).then(() => void running.delete(date)));
    }
    // With a result for every match, the page shows them at once and asks again for the newer ones
    const isAllKnown = items.every(({ id }) => entries.get(id)?.result !== undefined);
    const wait = isJustStarted && isAllKnown ? 0 : WAIT_MS;
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([running.get(date), new Promise((resolve) => (timer = setTimeout(resolve, wait)))]);
    clearTimeout(timer);
    const results = items.flatMap(({ id }) => {
      const result = entries.get(id)?.result;
      return result === undefined ? [] : [result];
    });
    if (items.length > 0 && results.length === 0 && failure) throw failure;
    const updatedAt = results.length ? Math.min(...items.flatMap(({ id }) => (entries.get(id)?.result === undefined ? [] : [entries.get(id)!.at]))) : null;
    return { results, updatedAt, isPartial: !(failure instanceof EspnPausedError) && items.some(isDue) };
  };
}
