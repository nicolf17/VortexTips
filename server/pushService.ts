// Alerts with the app closed: a clock (QStash) calls the server every two minutes, and it writes to each device.
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import webpush, { type PushSubscription } from 'web-push';
import { alertsOf, buildTracked, isInWindow, startOf, type Alert, type TrackedMatch, marketKey } from '../src/utils/alerts.ts';
import type { LiveMatch } from '../src/types/live.ts';
import type { PickStatus, SavedPick } from '../src/types/football.ts';
import { settleNba } from '../src/utils/nba.ts';
import { settlePick } from '../src/utils/trends.ts';
import { savedDataOf, settlePicks } from './accountService.ts';
import { fetchRecord } from './historyService.ts';
import { fetchNbaRecord } from './nbaService.ts';
import { fetchLiveMatch } from './liveService.ts';
import { hasStore, once, redis, toEntries } from './store.ts';

const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : null;
const CLOCK_TOKEN = process.env.QSTASH_TOKEN;
const CLOCK_URL = (process.env.QSTASH_URL || 'https://qstash.upstash.io').replace(/\/$/, '');
const EVERY = '*/2 * * * *'; // 720 calls a day; the free plan has 1,000

export const hasPush = Boolean(hasStore && CLOCK_TOKEN && SITE);

const MAX_DEVICES = 500;
const MAX_MATCHES = 30;
const DEVICES = 'devices';
const SENT_SECONDS = 5 * 24 * 3600;
// Only real push services: the server must not call any address a visitor sends
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;

interface Device {
  subscription: PushSubscription;
  /** The account signed in on it: its saved data is used instead of `tracked`. */
  sub: string | null;
  tracked: TrackedMatch[];
  /** Chosen by the browser: it stays the same when the address of the subscription changes. */
  deviceId?: string;
}

const vapid = () => once('vapid', () => webpush.generateVAPIDKeys());
export const pushKey = async (): Promise<string | null> => (hasPush ? (await vapid()).publicKey : null);

const clockSecret = () => once('clock_secret', () => randomBytes(32).toString('hex'));
export async function isClock(authorization: string | undefined): Promise<boolean> {
  if (!hasPush) return false;
  const [given, expected] = [authorization || '', `Bearer ${await clockSecret()}`].map((t) => createHash('sha256').update(t).digest());
  return timingSafeEqual(given, expected);
}

let isClockOn = false;
/** Starts the clock the first time somebody asks for alerts or for the picks of the day. */
export async function ensureClock() {
  if (isClockOn || !hasPush) return;
  const wanted = `${SITE} ${EVERY}`;
  const [current] = await redis(['GET', 'clock']);
  isClockOn = current === wanted;
  if (isClockOn) return;
  const res = await fetch(`${CLOCK_URL}/v2/schedules/${SITE}/api/push/tick`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${CLOCK_TOKEN}`,
      'Upstash-Cron': EVERY,
      'Upstash-Schedule-Id': 'vortextips-alerts',
      'Upstash-Retries': '0',
      'Upstash-Forward-Authorization': `Bearer ${await clockSecret()}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`The clock could not be started: ${res.status} ${(await res.text()).slice(0, 200)}`);
  await redis(['SET', 'clock', wanted]);
}

const idOf = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

function readSubscription(s: any): PushSubscription | null {
  try {
    const url = new URL(s.endpoint);
    if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.test(url.hostname) || s.endpoint.length > 1000) return null;
    if (![s.keys.p256dh, s.keys.auth].every((k) => typeof k === 'string' && /^[\w-]{10,200}=*$/.test(k))) return null;
    return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
  } catch {
    return null;
  }
}
const isTracked = (m: any): m is TrackedMatch =>
  /^\d+$/.test(m?.id) && /^[a-z0-9._]+$/i.test(m.leagueSlug) && Array.isArray(m.players) && Array.isArray(m.picks);

/** Saves a device and what it follows. false when it is not acceptable. */
export async function saveDevice(subscription: unknown, tracked: unknown, sub: string | null, deviceId?: unknown): Promise<boolean> {
  const valid = readSubscription(subscription);
  if (!valid || !Array.isArray(tracked) || tracked.length > 100 || !tracked.every(isTracked)) return false;
  const id = idOf(valid.endpoint);
  const [isKnown, count] = await redis(['HEXISTS', DEVICES, id], ['HLEN', DEVICES]);
  const isNamed = typeof deviceId === 'string' && /^[\w-]{20,60}$/.test(deviceId);
  // A new address of a device already here takes its place, with the memory of what it was sent
  const old = !isKnown && isNamed ? (toEntries((await redis(['HGETALL', DEVICES]))[0]) as [string, Device][]).filter(([, d]) => d.deviceId === deviceId) : [];
  if (!isKnown && !old.length && count >= MAX_DEVICES) throw new Error('Too many devices');
  for (const [oldId] of old) {
    await redis(['SUNIONSTORE', `sent:${id}`, `sent:${id}`, `sent:${oldId}`], ['EXPIRE', `sent:${id}`, SENT_SECONDS], ['HDEL', DEVICES, oldId], ['DEL', `sent:${oldId}`]);
  }
  const device: Device = { subscription: valid, sub, tracked: sub ? [] : tracked, ...(isNamed && { deviceId }) };
  await redis(['HSET', DEVICES, id, JSON.stringify(device)]);
  await ensureClock();
  return true;
}

export const forgetDevice = (endpoint: string) => redis(['HDEL', DEVICES, idOf(endpoint)], ['DEL', `sent:${idOf(endpoint)}`]);

/** Alerts the device has already shown inside the app. */
export async function markSeen(endpoint: string, keys: string[]) {
  const id = idOf(endpoint);
  const [isKnown] = await redis(['HEXISTS', DEVICES, id]);
  if (isKnown) await redis(['SADD', `sent:${id}`, ...keys], ['EXPIRE', `sent:${id}`, SENT_SECONDS]);
}

/** false when the push service did not take it. A device that no longer exists is forgotten. */
async function send(subscription: PushSubscription, message: { title: string; body: string; tag: string; url: string }): Promise<boolean> {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(message), {
      TTL: 3600, urgency: 'high', timeout: 10000, vapidDetails: { subject: SITE!, ...(await vapid()) },
    });
    return true;
  } catch (err: any) {
    console.error('Alert not delivered:', err?.statusCode || String(err));
    if (err?.statusCode === 404 || err?.statusCode === 410) await forgetDevice(subscription.endpoint);
    // Without an answer it may well have arrived: better one alert less than the same one twice
    return !err?.statusCode && /timeout|ECONNRESET|socket hang up/i.test(String(err));
  }
}

/** A few seconds later, so that there is time to close the app. */
export async function sendTest(endpoint: string): Promise<boolean> {
  const [saved] = await redis(['HGET', DEVICES, idOf(endpoint)]);
  if (!saved) return false;
  await new Promise((resolve) => setTimeout(resolve, 8000));
  return send(JSON.parse(saved).subscription, {
    title: 'Los avisos funcionan', body: 'Así te llegarán las alineaciones y tus picks, aunque la app esté cerrada.', tag: 'test', url: '/',
  });
}

const MINUTE = 60 * 1000;
const NOT_OVER_MS = 105 * MINUTE; // no match ends sooner
const GIVE_UP_MS = 3 * 24 * 60 * MINUTE; // the user is asked to mark it
const MAX_RESULTS = 10;
const TITLES: Record<Exclude<PickStatus, 'PENDING'>, string> = { WON: 'Pick ganado', LOST: 'Pick perdido', VOID: 'Pick anulado' };

interface Waiting {
  id: string;
  device: Device;
  /** Everything it follows, whenever it is played. */
  all: TrackedMatch[];
}

/** Looks for the results of the finished matches with pending picks, saves them in the accounts and tells the devices. */
async function settleFinished(waiting: Waiting[]): Promise<number> {
  const elapsed = (m: TrackedMatch) => Date.now() - (startOf(m) ?? Date.now());
  const over = waiting.map((w) => ({ ...w, all: w.all.filter((m) => isTracked(m) && m.picks.length && elapsed(m) > NOT_OVER_MS && elapsed(m) < GIVE_UP_MS) }));
  const matches = [...new Map(over.flatMap((w) => w.all.map((m) => [m.id, m] as const))).values()].slice(0, 30);
  if (matches.length === 0) return 0;
  // Asked every ten minutes at first, and less often when the result takes long to be published
  const isTurn = await redis(...matches.map((m) => ['SET', `result:${m.id}`, 1, 'NX', 'EX', elapsed(m) < 6 * 60 * MINUTE ? 600 : 7200]));
  const due = matches.filter((_, i) => isTurn[i]).slice(0, MAX_RESULTS);

  const settle = new Map<string, (p: SavedPick) => PickStatus | null>();
  await Promise.all(
    due.map(async ({ id, leagueSlug }) => {
      try {
        if (leagueSlug === 'nba') {
          const record = await fetchNbaRecord(id);
          if (record) settle.set(id, (p) => (p.selection.kind === 'nba' ? settleNba(p.selection, record) : null));
        } else {
          const record = await fetchRecord(leagueSlug, id);
          if (record) settle.set(id, (p) => (p.selection.kind === 'nba' ? null : settlePick(p.selection, record)));
        }
      } catch (err) {
        console.error(`Result of ${id} not loaded:`, String(err));
      }
    })
  );

  const accounts = new Map<string, Map<string, PickStatus>>();
  const news = over.flatMap(({ id, device, all }) =>
    all.flatMap((m) => m.picks.flatMap((pick) => {
      const status = settle.get(m.id)?.(pick);
      if (!status || status === 'PENDING') return [];
      if (device.sub) accounts.set(device.sub, (accounts.get(device.sub) || new Map()).set(pick.id, status));
      return [{ id, device, m, pick, status }];
    }))
  );
  await Promise.all([...accounts].map(([sub, results]) =>
    settlePicks(sub, results).catch((err) => console.error('Results not saved in an account:', String(err)))
  ));
  let sent = 0;
  for (const { id, device, m, pick, status } of news) {
    // The same key as the alert during the match: nobody is told twice
    const key = `${status.toLowerCase()}_${marketKey(pick)}`;
    const [isNew] = await redis(['SADD', `sent:${id}`, key], ['EXPIRE', `sent:${id}`, SENT_SECONDS]);
    if (!isNew) continue;
    const isSent = await send(device.subscription, messageOf({ key, title: TITLES[status], body: `${pick.label}\n${m.homeName} vs ${m.awayName}`, match: m }));
    if (isSent) sent++;
    else await redis(['SREM', `sent:${id}`, key]);
  }
  return sent;
}

const messageOf = (a: Alert) => ({ title: a.title, body: a.body, tag: a.key, url: `/?ver=${a.match.leagueSlug}:${a.match.id}:${a.match.dateKey}` });

/** One round: looks at the matches somebody is waiting for and tells each device what is new. */
export async function runClock(): Promise<{ devices: number; matches: number; sent: number }> {
  const devices = toEntries((await redis(['HGETALL', DEVICES]))[0]) as [string, Device][];
  const users = new Map<string, TrackedMatch[]>();
  for (const sub of new Set(devices.flatMap(([, d]) => (d.sub ? [d.sub] : [])))) {
    const { followed, picks } = await savedDataOf(sub);
    users.set(sub, buildTracked(followed, picks));
  }
  const waiting = devices.map(([id, device]) => {
    const all = (device.sub ? users.get(device.sub) : device.tracked) || [];
    return { id, device, all, matches: all.filter((m) => isTracked(m) && isInWindow(m)) };
  });
  const wanted = new Map(waiting.flatMap((w) => w.matches.map((m) => [m.id, m] as const)));
  const ids = [...wanted.keys()];
  const over = ids.length ? (await redis(['MGET', ...ids.map((id) => `over:${id}`)]))[0] : [];
  const due = ids.filter((_, i) => !over[i]).slice(0, MAX_MATCHES);

  const live = new Map<string, LiveMatch>();
  await Promise.all(
    due.map(async (id) => {
      try {
        const match = await fetchLiveMatch(wanted.get(id)!.leagueSlug, id);
        if (match) live.set(id, match);
      } catch (err) {
        console.error(`Match ${id} not loaded for alerts:`, String(err));
      }
    })
  );

  let sent = 0;
  await Promise.all(
    waiting.map(async ({ id, device, matches }) => {
      for (const m of matches) {
        const now = live.get(m.id);
        if (!now) continue;
        try {
          for (const alert of alertsOf(m, now)) {
            const [isNew] = await redis(['SADD', `sent:${id}`, alert.key], ['EXPIRE', `sent:${id}`, SENT_SECONDS]);
            if (!isNew) continue;
            if (await send(device.subscription, messageOf(alert))) sent++;
            else await redis(['SREM', `sent:${id}`, alert.key]); // tried again in the next round
          }
        } catch (err) {
          console.error(`Alerts of ${m.id} failed:`, String(err));
        }
      }
    })
  );
  const ended = [...live.values()].filter((m) => m.state === 'post').map((m) => ['SET', `over:${m.id}`, 1, 'EX', 2 * 24 * 3600]);
  await redis(...ended);
  sent += await settleFinished(waiting).catch((err) => {
    console.error('Results not checked:', String(err));
    return 0;
  });
  return { devices: devices.length, matches: due.length, sent };
}
