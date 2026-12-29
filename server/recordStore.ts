// Finished matches never change: kept in memory, on disk where there is one that can be written, and in the database when it
// is configured, so that a new instance of the server does not ask ESPN for all of them again.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { hasStore, redis } from './store.ts';

// On Vercel only the temporary folder can be written
export const CACHE_DIR = process.env.VERCEL ? path.join(os.tmpdir(), 'vortextips') : path.resolve(process.cwd(), '.cache');
const KEEP_SECONDS = 45 * 24 * 3600;

export const readSaved = <T>(file: string): T[] => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return []; // First run, or an unreadable file: it is built again
  }
};
export const writeSaved = (file: string, items: unknown[]) => {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const temp = `${file}.${process.pid}`;
  fs.writeFileSync(temp, JSON.stringify(items));
  fs.renameSync(temp, file);
};

export function createRecords<R extends { id: string }>(kind: string, max: number) {
  const file = path.join(CACHE_DIR, `${kind}.json`);
  const records = new Map(readSaved<R>(file).map((r) => [r.id, r]));
  const keyOf = (id: string) => `record:${kind}:${id}`;
  let unsaved: R[] = [];
  let timer: NodeJS.Timeout | null = null;

  const save = () => {
    timer = null;
    try {
      while (records.size > max) records.delete(records.keys().next().value!);
      writeSaved(file, [...records.values()]);
    } catch (err) {
      console.error(`${kind} not saved to disk:`, String(err));
    }
    const batch = unsaved.splice(0);
    if (hasStore && batch.length) {
      redis(...batch.map((r) => ['SET', keyOf(r.id), JSON.stringify(r), 'EX', KEEP_SECONDS]))
        .catch((err) => console.error(`${kind} not saved to the database:`, String(err)));
    }
  };

  return {
    get: (id: string) => records.get(id),
    set: (record: R) => {
      records.set(record.id, record);
      unsaved.push(record);
      timer ??= setTimeout(save, 1000);
    },
    /** Brings from the database the ones that are missing here. */
    preload: async (ids: string[]) => {
      const missing = ids.filter((id) => !records.has(id));
      if (!hasStore || missing.length === 0) return;
      try {
        const [found] = await redis(['MGET', ...missing.map(keyOf)]);
        for (const text of found as (string | null)[]) {
          if (!text) continue;
          const record: R = JSON.parse(text);
          records.set(record.id, record);
        }
      } catch (err) {
        console.error(`${kind} not read from the database:`, String(err));
      }
    },
  };
}
