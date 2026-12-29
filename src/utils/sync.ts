// Shared by the page and the server. Each saved thing travels on its own with the moment it changed:
// the latest change wins, and a deleted one is kept as null so that it does not come back from another device.
import type { SavedPick } from '../types/football';
import type { FollowedMatch } from './alerts';

export interface SyncItem {
  v: unknown;
  t: number;
}
export type SyncItems = Record<string, SyncItem>;

export interface SavedData {
  picks: SavedPick[];
  followed: FollowedMatch[];
  leagues: string[];
}

export const LEAGUES_KEY = 'leagues';

export const toItems = (d: SavedData): Record<string, unknown> => ({
  ...Object.fromEntries(d.picks.map((p) => [`p:${p.id}`, p])),
  ...Object.fromEntries(d.followed.map((m) => [`f:${m.id}`, m])),
  [LEAGUES_KEY]: d.leagues,
});

const createdAt = (p: SavedPick) => Number(p.id.split('_')[1]) || 0;

/** The data once the given items are written over it. */
export function applyItems(d: SavedData, items: SyncItems): SavedData {
  const all = toItems(d);
  for (const [key, { v }] of Object.entries(items)) {
    if (v === null) delete all[key];
    else all[key] = v;
  }
  const of = <T,>(prefix: string) => Object.entries(all).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v as T);
  return {
    picks: of<SavedPick>('p:').sort((a, b) => createdAt(b) - createdAt(a)),
    followed: of<FollowedMatch>('f:'),
    leagues: Array.isArray(all[LEAGUES_KEY]) ? (all[LEAGUES_KEY] as string[]) : d.leagues,
  };
}
