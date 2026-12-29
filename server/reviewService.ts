// The review of a day needs hundreds of finished matches. It is done match by match: each request answers with what is
// ready, so the first picks show in seconds, and the next one goes on from there.
import { EspnPausedError } from './espnClient.ts';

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
}

/** `review` looks at one match; its answer is kept for ten minutes, and shown while a newer one is on its way. */
export function createReview<T extends { id: string }, R>(name: string, review: (item: T, date: string) => Promise<R>) {
  const entries = new Map<string, Entry<R>>();
  const running = new Map<string, Promise<void>>();
  const isFresh = (e: Entry<R> | undefined) => Boolean(e) && Date.now() - e!.at < FRESH_MS;

  return async (date: string, items: T[]): Promise<Review<R>> => {
    for (const [id, e] of entries) if (Date.now() - e.at > KEEP_MS) entries.delete(id);
    const isDue = ({ id }: T) => {
      const e = entries.get(id);
      return !isFresh(e) || (e!.result === undefined && e!.tries < MAX_TRIES);
    };
    let failure: unknown = null;
    if (!running.has(date) && items.some(isDue)) {
      const queue = items.filter(isDue);
      const work = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          const before = entries.get(item.id);
          try {
            entries.set(item.id, { result: await review(item, date), at: Date.now(), tries: 0 });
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
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([running.get(date), new Promise((resolve) => (timer = setTimeout(resolve, WAIT_MS)))]);
    clearTimeout(timer);
    const results = items.flatMap(({ id }) => {
      const result = entries.get(id)?.result;
      return result === undefined ? [] : [result];
    });
    if (items.length > 0 && results.length === 0 && failure) throw failure;
    return { results, isPartial: !(failure instanceof EspnPausedError) && items.some(isDue) };
  };
}
