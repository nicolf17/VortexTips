// Sign in with Google and the user's saved picks. Only the account number, name and photo are kept, never the email.
import { randomBytes } from 'crypto';
import type { Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import type { PickStatus, SavedPick } from '../src/types/football.ts';
import { applyItems, type SavedData, type SyncItem, type SyncItems } from '../src/utils/sync.ts';
import { hasStore, redis, toEntries } from './store.ts';

export const googleClientId = (hasStore && process.env.GOOGLE_CLIENT_ID?.trim()) || null;
const google = new OAuth2Client();

const COOKIE = 'vt_session';
const SESSION_SECONDS = 90 * 24 * 3600;
const MAX_ITEMS = 3000;

export interface Account {
  sub: string;
  name: string;
  picture: string | null;
}

const tokenOf = (req: Request): string | null => {
  const token = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return token && /^[\w-]{40,}$/.test(token) ? token : null;
};

const setCookie = (req: Request, res: Response, value: string, seconds: number) =>
  res.cookie(COOKIE, value, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: seconds * 1000,
    secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
  });

/** null when nobody has signed in. */
export async function accountOf(req: Request): Promise<Account | null> {
  const token = tokenOf(req);
  if (!hasStore || !token) return null;
  const [saved] = await redis(['GET', `session:${token}`]);
  return saved ? JSON.parse(saved) : null;
}

/** Checks the credential with Google's keys and opens a session. null when it is not valid. */
export async function signIn(req: Request, res: Response, credential: string): Promise<Account | null> {
  if (!googleClientId) return null;
  let payload;
  try {
    payload = (await google.verifyIdToken({ idToken: credential, audience: googleClientId })).getPayload();
  } catch (err) {
    console.error('Google credential rejected:', err instanceof Error ? err.message.split(':')[0] : 'unknown');
    return null;
  }
  if (!payload?.sub) return null;
  const account: Account = { sub: payload.sub, name: payload.given_name || payload.name || 'Tu cuenta', picture: payload.picture || null };
  const token = randomBytes(32).toString('base64url');
  await redis(['SET', `session:${token}`, JSON.stringify(account), 'EX', SESSION_SECONDS]);
  setCookie(req, res, token, SESSION_SECONDS);
  return account;
}

export async function signOut(req: Request, res: Response) {
  const token = tokenOf(req);
  if (token) await redis(['DEL', `session:${token}`]);
  setCookie(req, res, '', 0);
}

const isKey = (key: string) => key === 'leagues' || /^[pf]:[\w-]{1,80}$/.test(key);
const isItem = (i: any): i is SyncItem => typeof i?.t === 'number' && i.t >= 0 && (i.v === null || typeof i.v === 'object');

const storedItems = async (sub: string): Promise<SyncItems> => Object.fromEntries(toEntries((await redis(['HGETALL', `user:${sub}`]))[0]));

/** Keeps the newest version of each item and returns everything. null when the data is not acceptable. */
export async function syncItems(sub: string, incoming: unknown): Promise<SyncItems | null> {
  const entries = Object.entries((incoming || {}) as Record<string, unknown>);
  if (entries.length > MAX_ITEMS || !entries.every(([k, i]) => isKey(k) && isItem(i) && JSON.stringify(i).length < 8000)) return null;
  const stored = await storedItems(sub);
  if (Object.keys({ ...stored, ...(incoming as object) }).length > MAX_ITEMS) return null;
  const now = Date.now();
  const newer = (entries as [string, SyncItem][])
    .map(([k, i]): [string, SyncItem] => [k, { v: i.v, t: Math.min(i.t, now) }]) // a clock ahead must not win forever
    .filter(([k, i]) => !stored[k] || i.t > stored[k].t);
  if (newer.length) await redis(['HSET', `user:${sub}`, ...newer.flatMap(([k, i]) => [k, JSON.stringify(i)])]);
  return { ...stored, ...Object.fromEntries(newer) };
}

export const savedDataOf = async (sub: string): Promise<SavedData> =>
  applyItems({ picks: [], followed: [], leagues: [] }, await storedItems(sub));

/** Writes the results of some pending picks. A change the user makes meanwhile is newer, so it wins. */
export async function settlePicks(sub: string, results: Map<string, PickStatus>) {
  const changes = Object.entries(await storedItems(sub)).flatMap(([key, item]): [string, SyncItem][] => {
    const pick = item.v as SavedPick | null;
    const status = key.startsWith('p:') && pick?.status === 'PENDING' && results.get(pick.id);
    return status ? [[key, { v: { ...pick, status, note: undefined }, t: item.t + 1 }]] : [];
  });
  if (changes.length) await syncItems(sub, Object.fromEntries(changes));
}

export const deleteData = (sub: string) => redis(['DEL', `user:${sub}`]);
