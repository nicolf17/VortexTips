// What every instance of the server shares for a while, so that one can go on from what another has done.
// Without a database it stays in this process, which is enough on one's own computer.
import { deflateRawSync, inflateRawSync } from 'zlib';
import { hasStore, redis, toEntries } from './store.ts';

// Compressed: the free plan has a limit of traffic
const pack = (v: unknown) => deflateRawSync(JSON.stringify(v)).toString('base64');
const unpack = (text: string) => JSON.parse(inflateRawSync(Buffer.from(text, 'base64')).toString());

/** null when there is nothing. A failing database never stops the page: things are loaded again instead. */
export async function readShared<T>(key: string): Promise<T | null> {
  if (!hasStore) return null;
  try {
    const [saved] = await redis(['GET', key]);
    return saved ? unpack(saved) : null;
  } catch (err) {
    console.error(`${key} not read:`, String(err));
    return null;
  }
}

export async function writeShared(key: string, value: unknown, seconds: number): Promise<void> {
  if (!hasStore) return;
  try {
    await redis(['SET', key, pack(value), 'EX', seconds]);
  } catch (err) {
    console.error(`${key} not saved:`, String(err));
  }
}

export async function readTable<T>(key: string): Promise<[string, T][]> {
  if (!hasStore) return [];
  try {
    return toEntries((await redis(['HGETALL', key]))[0]).map(([field, text]) => [field, unpack(text)]);
  } catch (err) {
    console.error(`${key} not read:`, String(err));
    return [];
  }
}

export async function writeRow(key: string, field: string, value: unknown, seconds: number): Promise<void> {
  if (!hasStore) return;
  try {
    await redis(['HSET', key, field, JSON.stringify(pack(value))], ['EXPIRE', key, seconds]);
  } catch (err) {
    console.error(`${key} not saved:`, String(err));
  }
}
