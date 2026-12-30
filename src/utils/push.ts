import { forgetPushDevice, savePushDevice, sendSeenAlerts } from '../services/api';
import type { TrackedMatch } from './alerts';

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
// iPads introduce themselves as Macs
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

/** Safari on iPhone only allows alerts once the app is on the home screen. */
export const needsHomeScreen = () => isApple() && !isStandalone();

export const canPush = () => window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window;

export const registerWorker = () => {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch((e) => console.error('Service worker not registered:', e));
};

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const toKey = (bytes: ArrayBuffer | null | undefined) =>
  bytes ? btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';

/** Address where this device receives alerts. It is asked for again if the server's key changed. */
export async function subscribe(serverKey: string): Promise<PushSubscription> {
  const { pushManager } = await navigator.serviceWorker.ready;
  const current = await pushManager.getSubscription();
  if (current && toKey(current.options.applicationServerKey) === serverKey.replace(/=+$/, '')) return current;
  if (current) {
    await forgetPushDevice(current.endpoint).catch(() => undefined);
    await current.unsubscribe();
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(serverKey) });
}

const DEVICE_KEY = 'vortextips_device';
/** The same for this browser even when the address of its alerts changes, so the server replaces the old one. */
function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

/** Alerts that already arrived here as notifications. */
export async function receivedAlerts(): Promise<Set<string>> {
  try {
    const known = await (await caches.open('vortextips-received')).keys();
    return new Set(known.map((r) => decodeURIComponent(new URL(r.url).pathname.replace('/received/', ''))));
  } catch (e) {
    console.error('Received alerts not read:', e);
    return new Set();
  }
}

/** Tells the server what was seen inside the app, so that it does not send it again. */
export async function tellSeen(keys: string[]) {
  const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (subscription) await sendSeenAlerts(subscription.endpoint, keys);
}

const DAY = 24 * 3600 * 1000;
/** Tells the server what this device follows, from yesterday on. */
export const saveTracked = (subscription: PushSubscription, tracked: TrackedMatch[]) => {
  const from = new Date(Date.now() - DAY).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  return savePushDevice(subscription.toJSON(), deviceId(), tracked.filter((m) => m.dateKey >= from).slice(0, 100));
};
