import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { SavedPick } from '../types/football';
import type { LiveMatch } from '../types/live';
import { fetchLive, requestPushTest } from '../services/api';
import { Alert, alertsOf, buildTracked, FollowedMatch, FollowedPlayer, isInWindow, startOf, TrackedMatch } from './alerts';
import { formatColombia12h } from './dateUtils';
import { canPush, needsHomeScreen, receivedAlerts, saveTracked, subscribe, tellSeen } from './push';
import { useRefresh } from './useData';
import { LIVE_MS } from './useLiveMatch';
import type { PickMatch } from './usePicks';

const STORAGE_KEY = 'vortextips_followed';
const SENT_KEY = 'vortextips_alerts_sent';
const PUSH_KEY = 'vortextips_has_push';
const KEEP_MS = 60 * 24 * 3600 * 1000;
const read = <T,>(key: string): T[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Not saved in this browser:', e);
  }
};

/** A match that ended earlier today is asked for once. */
const needsData = (m: TrackedMatch, live: LiveMatch | undefined): boolean => live?.state !== 'post' && isInWindow(m, live ? 6 : 24);

export type Permission = 'granted' | 'denied' | 'default' | 'unsupported' | 'home-screen';
const currentPermission = (): Permission =>
  needsHomeScreen() ? 'home-screen' : typeof Notification === 'undefined' || !window.isSecureContext ? 'unsupported' : Notification.permission;

function showSystemAlert(a: Pick<Alert, 'key' | 'title' | 'body'>, onClick?: () => void): boolean {
  if (currentPermission() !== 'granted') return false;
  try {
    const n = new Notification(a.title, { body: a.body, tag: a.key });
    n.onclick = () => {
      window.focus();
      n.close();
      onClick?.();
    };
    return true;
  } catch (e) {
    console.error('System notification not shown:', e); // Chrome on Android refuses them from a page
    return false;
  }
}

/** Followed matches and players, their live data, and the alerts they raise while the app is open. */
export function useTrackingState(picks: SavedPick[], onOpen: (m: TrackedMatch) => void) {
  const [device, setDevice] = useState<PushSubscription | null>(null);
  const [followed, setFollowed] = useState<FollowedMatch[]>(() =>
    read<FollowedMatch>(STORAGE_KEY).filter((m) => Date.now() - (startOf(m) ?? 0) < KEEP_MS)
  );
  const [live, setLive] = useState<Record<string, LiveMatch>>({});
  const [toasts, setToasts] = useState<Alert[]>([]);
  const [permission, setPermission] = useState<Permission>(currentPermission);
  const sent = useRef(new Set(read<string>(SENT_KEY)));

  useEffect(() => write(STORAGE_KEY, followed), [followed]);

  const tracked = useMemo(() => buildTracked(followed, picks), [followed, picks]);

  const latest = useRef({ tracked, live, onOpen });
  latest.current = { tracked, live, onOpen };

  // It keeps going with the tab in the background: that is when an alert is useful
  const isLoading = useRef(false);
  const refresh = async () => {
    const due = latest.current.tracked.filter((m) => needsData(m, latest.current.live[m.id])).slice(0, 30);
    if (due.length === 0 || isLoading.current) return;
    isLoading.current = true;
    try {
      const matches = await fetchLive(due);
      setLive((prev) => ({ ...prev, ...Object.fromEntries(matches.map((m) => [m.id, m])) }));
    } catch (e) {
      console.error('Followed matches not refreshed:', e);
    } finally {
      isLoading.current = false;
    }
  };
  useRefresh(refresh);
  const ids = tracked.map((m) => m.id).join();
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, LIVE_MS);
    return () => clearInterval(timer);
  }, [ids]);

  useEffect(() => {
    const fresh = tracked.flatMap((m) => (live[m.id] ? alertsOf(m, live[m.id]) : [])).filter((a) => !sent.current.has(a.key));
    if (fresh.length === 0) return;
    const isLooking = document.visibilityState === 'visible' && document.hasFocus();
    // Remembered from the last time, because registering the device takes a while after opening the app
    const hasPush = read<boolean>(PUSH_KEY).length > 0 && currentPermission() === 'granted';
    if (hasPush && !isLooking) return; // the server is the one that writes to it
    for (const a of fresh) sent.current.add(a.key);
    const known = read<string>(SENT_KEY); // another tab may have shown it
    write(SENT_KEY, [...new Set([...known, ...sent.current])].slice(-300));
    const unseen = fresh.filter((a) => !known.includes(a.key));
    const show = (alerts: Alert[]) => alerts.length > 0 && setToasts((prev) => [...prev, ...alerts].slice(-4));
    if (!hasPush) {
      if (!isLooking) unseen.forEach((a) => showSystemAlert(a, () => latest.current.onOpen(a.match)));
      show(unseen);
      return;
    }
    receivedAlerts().then((received) => {
      const news = unseen.filter((a) => !received.has(a.key));
      show(news);
      if (news.length) tellSeen(news.map((a) => a.key)).catch((e) => console.error('Seen alerts not noted:', e));
    });
  }, [live, tracked]);

  const askPermission = async () => {
    if (currentPermission() !== 'default') return setPermission(currentPermission());
    try {
      await Notification.requestPermission();
    } catch (e) {
      console.error('Notification permission not requested:', e);
    }
    setPermission(currentPermission());
  };

  const toFollowed = (m: PickMatch, players: FollowedPlayer[] = []): FollowedMatch => ({
    id: m.id, leagueSlug: m.leagueSlug || '', dateKey: m.dateKey || '', kickoffTime: formatColombia12h(m.startTime || m.kickoffTime),
    homeName: m.homeTeam.name, awayName: m.awayTeam.name, players,
  });

  return {
    tracked,
    live,
    toasts,
    permission,
    askPermission,
    /** Alerts reach this device with the app closed. */
    hasDevice: device !== null,
    testAlert: async () => {
      if (device) await requestPushTest(device.endpoint);
      else showSystemAlert({ key: `test_${Date.now()}`, title: 'Los avisos funcionan', body: 'Así te llegarán las alineaciones y tus picks.' });
    },
    /** Keeps this device registered with what it follows. It is not when permission or the server are missing. */
    connectDevice: async (pushKey: string | null) => {
      if (!pushKey || currentPermission() !== 'granted' || !canPush()) {
        write(PUSH_KEY, []);
        return setDevice(null);
      }
      try {
        const subscription = await subscribe(pushKey);
        await saveTracked(subscription, latest.current.tracked);
        write(PUSH_KEY, [true]);
        setDevice(subscription);
      } catch (e) {
        console.error('Device not registered for alerts:', e);
        setDevice(null);
      }
    },
    followed,
    setFollowed,
    dismiss: (key: string) => setToasts((prev) => prev.filter((a) => a.key !== key)),
    isFollowed: (id: string) => followed.some((m) => m.id === id),
    isPlayerFollowed: (matchId: string, playerId: string) => Boolean(followed.find((m) => m.id === matchId)?.players.some((p) => p.id === playerId)),
    unfollow: (id: string) => setFollowed((prev) => prev.filter((m) => m.id !== id)),
    toggleMatch: (m: PickMatch) => {
      if (!followed.some((f) => f.id === m.id)) askPermission();
      setFollowed((prev) => (prev.some((f) => f.id === m.id) ? prev.filter((f) => f.id !== m.id) : [...prev, toFollowed(m)]));
    },
    /** Followed quietly, without asking for permission. */
    addMatches: (matches: PickMatch[]) =>
      setFollowed((prev) => [...prev, ...matches.filter((m) => !prev.some((f) => f.id === m.id)).map((m) => toFollowed(m))]),
    /** Following a player also follows the match. */
    togglePlayer: (m: PickMatch, player: FollowedPlayer) =>
      setFollowed((prev) => {
        const known = prev.find((f) => f.id === m.id);
        if (!known) return [...prev, toFollowed(m, [player])];
        const players = known.players.some((p) => p.id === player.id) ? known.players.filter((p) => p.id !== player.id) : [...known.players, player];
        return prev.map((f) => (f.id === m.id ? { ...f, players } : f));
      }),
  };
}

export type Tracking = ReturnType<typeof useTrackingState>;
export const TrackingContext = createContext<Tracking | null>(null);
export const useTracking = (): Tracking => {
  const tracking = useContext(TrackingContext);
  if (!tracking) throw new Error('TrackingContext is missing');
  return tracking;
};
