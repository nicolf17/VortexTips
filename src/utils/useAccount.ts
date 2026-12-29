import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteAccountData, fetchAccount, signInWithGoogle, signOutAccount, syncAccount } from '../services/api';
import { applyItems, SavedData, SyncItems, toItems } from './sync';

const META_KEY = 'vortextips_sync';
const EMPTY: SavedData = { picks: [], followed: [], leagues: [] };

export interface Account {
  sub: string;
  name: string;
  picture: string | null;
}

/** What was last seen of each saved thing, when it changed, and whether the account already has it. */
interface Meta {
  owner: string | null;
  items: Record<string, { json: string | null; t: number; isSaved: boolean }>;
}

function loadMeta(): Meta {
  try {
    const saved = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (saved?.items) return saved;
  } catch (e) {
    console.error('Sync notes not read:', e);
  }
  return { owner: null, items: {} };
}

/** Notes what changed since the last look. */
function review(meta: Meta, data: SavedData) {
  const now = toItems(data);
  // Something never noted before may be old, so anything the account has wins over it
  const isFirst = Object.keys(meta.items).length === 0;
  for (const [key, value] of Object.entries(now)) {
    const json = JSON.stringify(value);
    if (meta.items[key]?.json === json) continue;
    meta.items[key] = { json, t: isFirst ? 1 : Date.now(), isSaved: false };
  }
  for (const [key, item] of Object.entries(meta.items)) {
    if (item.json !== null && !(key in now)) meta.items[key] = { json: null, t: Date.now(), isSaved: false };
  }
}

export type SyncState = 'idle' | 'saving' | 'saved' | 'error';

/** Sign in with Google, and the saved data kept equal on every device of the account. */
export function useAccount(data: SavedData, replace: (change: (d: SavedData) => SavedData) => void) {
  const [config, setConfig] = useState<{ googleClientId: string | null; pushKey: string | null } | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const meta = useRef<Meta>(loadMeta());
  const latest = useRef({ data, account, replace });
  latest.current = { data, account, replace };

  const saveMeta = () => {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta.current));
    } catch (e) {
      console.error('Sync notes not saved:', e);
    }
  };

  /** Empties this browser: the data belongs to an account that is no longer the one in use. */
  const clear = () => {
    meta.current = { owner: null, items: {} };
    latest.current.replace((d) => ({ ...EMPTY, leagues: d.leagues }));
    saveMeta();
  };

  const running = useRef<Promise<boolean> | null>(null);
  /** Sends what changed and receives the rest. false when it could not be done. */
  const sync = useCallback((): Promise<boolean> => {
    if (running.current) return running.current.then(() => sync());
    if (!latest.current.account) return Promise.resolve(false);
    const run = async () => {
      const m = meta.current;
      const sent = Object.entries(m.items).filter(([, i]) => !i.isSaved);
      const items: SyncItems = Object.fromEntries(sent.map(([k, i]) => [k, { v: i.json === null ? null : JSON.parse(i.json), t: i.t }]));
      setSyncState('saving');
      try {
        const saved = await syncAccount(items);
        if (meta.current !== m) return false; // signed out meanwhile
        const news: SyncItems = {};
        for (const [key, item] of Object.entries(saved)) {
          const mine = m.items[key];
          const json = item.v === null ? null : JSON.stringify(item.v);
          // Changed again while it was being sent: it goes in the next one
          if (mine && !mine.isSaved && mine.t > (items[key]?.t ?? 0)) continue;
          if (!mine ? json !== null : mine.json !== json) news[key] = item;
          m.items[key] = { json, t: item.t, isSaved: true };
        }
        if (Object.keys(news).length) latest.current.replace((d) => applyItems(d, news));
        saveMeta();
        setSyncState('saved');
        return true;
      } catch (e) {
        console.error('Not synced:', e);
        setSyncState('error');
        if (e instanceof Error && e.message.startsWith('Inicia sesión')) setAccount(null);
        return false;
      }
    };
    running.current = run().finally(() => (running.current = null));
    return running.current;
  }, []);

  const start = (next: Account) => {
    // This browser has the data of somebody else
    if (meta.current.owner && meta.current.owner !== next.sub) clear();
    meta.current.owner = next.sub;
    saveMeta();
    latest.current.account = next;
    setAccount(next);
  };

  useEffect(() => {
    fetchAccount()
      .then(({ account: known, ...rest }) => {
        setConfig(rest);
        if (known) start(known);
      })
      .catch((e) => console.error('Account not loaded:', e));
  }, []);

  // Every change is noted at once and sent shortly after
  useEffect(() => {
    review(meta.current, data);
    saveMeta();
    if (!account || Object.values(meta.current.items).every((i) => i.isSaved)) return;
    const timer = setTimeout(sync, 1000);
    return () => clearTimeout(timer);
  }, [data.picks, data.followed, data.leagues, account]);

  // What changed on another device
  useEffect(() => {
    if (!account) return;
    sync();
    const onVisibility = () => sync();
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(() => document.visibilityState === 'visible' && sync(), 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
    };
  }, [account?.sub]);

  return {
    config,
    account,
    syncState,
    signIn: async (credential: string) => start(await signInWithGoogle(credential)),
    /** Everything has to be in the account before it leaves this browser. */
    signOut: async () => {
      if (!(await sync())) throw new Error('No se pudieron guardar tus últimos cambios, así que no se cerró la sesión. Inténtalo de nuevo.');
      await signOutAccount();
      latest.current.account = null;
      setAccount(null);
      clear();
      setSyncState('idle');
    },
    /** Deletes the copy in the account; this browser keeps its own. */
    deleteData: async () => {
      await deleteAccountData();
      latest.current.account = null;
      setAccount(null);
      meta.current = { owner: null, items: {} };
      review(meta.current, latest.current.data);
      saveMeta();
      setSyncState('idle');
    },
  };
}

export type AccountStore = ReturnType<typeof useAccount>;
