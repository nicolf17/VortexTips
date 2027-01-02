// The picks the app showed, so that its hits can be counted. A pick is saved the first time it comes out, always before
// the match, and never replaced: a history that could be rewritten would prove nothing.
import path from 'path';
import {
  RESULT_GROUPS, summarizeHistory, type ClosingPrice, type HistoryAnswer, type HistoryFilter, type HistoryKind, type HistoryPick,
} from '../src/utils/history.ts';
import { settleNba } from '../src/utils/nba.ts';
import { settlePick } from '../src/utils/trends.ts';
import { EspnPausedError } from './espnClient.ts';
import { fetchRecord } from './historyService.ts';
import { fetchNbaRecord } from './nbaService.ts';
import { CACHE_DIR, readSaved, writeSaved } from './recordStore.ts';
import { hasStore, redis, toEntries } from './store.ts';

const HOUR = 3600 * 1000;
const OVER_MS = 3 * HOUR; // after kickoff; by then nearly every match has its result
const GIVE_UP_MS = 4 * 24 * HOUR; // postponed, or a figure ESPN never published
const SETTLE_AT_ONCE = 20;
const MONTHS = 3;
const LISTED = 40;

const keyOf = (p: Pick<HistoryPick, 'matchId' | 'kind'>) => `${p.matchId}:${p.kind}`;
const hashOf = (month: string) => `history:${month}`;
const recentMonths = () => {
  // A month more, for the picks of the first days of the next one
  const [year, month] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }).split('-').map(Number);
  return Array.from({ length: MONTHS + 1 }, (_, i) => new Date(Date.UTC(year, month - i, 1)).toISOString().slice(0, 7));
};

// Without a database: memory and disk, enough for one computer
const FILE = path.join(CACHE_DIR, 'pick-history.json');
let local: Map<string, HistoryPick> | null = null;
const localPicks = () => (local ??= new Map(readSaved<HistoryPick>(FILE).map((p) => [keyOf(p), p])));

type NewPick = Pick<HistoryPick, 'selection' | 'label' | 'estimate'> & { odd: number | null };

/** Saves what the review of a match chose. A failure is only noted: the picks are shown anyway. */
export async function rememberPicks(
  match: Omit<HistoryPick, 'kind' | 'savedAt' | 'status' | keyof NewPick>, best: { value: NewPick; likely: NewPick | null } | null
) {
  const now = Date.now();
  if (!best || !(match.startsAt > now)) return;
  const picks = (['value', 'likely'] as const).flatMap((kind): HistoryPick[] => {
    const pick = best[kind];
    if (!pick?.odd) return [];
    const { selection, label, estimate, odd } = pick;
    return [{ ...match, kind, savedAt: now, selection, label, estimate, isCorrected: true, odd, status: 'PENDING' }];
  });
  try {
    if (hasStore) {
      await redis(...picks.map((p) => ['HSETNX', hashOf(p.dateKey.slice(0, 7)), keyOf(p), JSON.stringify(p)]));
      return;
    }
    const isNew = picks.filter((p) => !localPicks().has(keyOf(p)));
    for (const p of isNew) localPicks().set(keyOf(p), p);
    if (isNew.length) writeSaved(FILE, [...localPicks().values()]);
  } catch (err) {
    console.error(`Picks of ${match.matchId} not added to the history:`, String(err));
  }
}

/** In the last hour before a match, notes what its saved picks pay now: the last note is the closing price. */
export async function noteClosing(
  match: Pick<HistoryPick, 'matchId' | 'dateKey' | 'startsAt'>, priceOf: (s: HistoryPick['selection']) => ClosingPrice | null
) {
  const isNear = () => match.startsAt > Date.now() && match.startsAt - Date.now() <= HOUR;
  if (!isNear()) return;
  try {
    const keys = (['value', 'likely'] as const).map((kind) => keyOf({ matchId: match.matchId, kind }));
    const saved: (HistoryPick | undefined)[] = hasStore
      ? (await redis(...keys.map((k) => ['HGET', hashOf(match.dateKey.slice(0, 7)), k]))).map((text) => (text ? JSON.parse(text) : undefined))
      : keys.map((k) => localPicks().get(k));
    const changed = saved.flatMap((p) => {
      const close = p?.status === 'PENDING' ? priceOf(p.selection) : null;
      return p && close && (close.odd !== p.close?.odd || close.line !== p.close?.line) ? [{ ...p, close }] : [];
    });
    if (isNear()) await savePicks(changed);
  } catch (err) {
    console.error(`Closing price of ${match.matchId} not noted:`, String(err));
  }
}

async function loadPicks(): Promise<HistoryPick[]> {
  const months = recentMonths();
  if (!hasStore) return [...localPicks().values()].filter((p) => months.includes(p.dateKey.slice(0, 7)));
  const answers = await redis(...months.map((m) => ['HGETALL', hashOf(m)]));
  return answers.flatMap((flat) => toEntries(flat).map(([, p]) => p as HistoryPick));
}

async function savePicks(picks: HistoryPick[]) {
  if (picks.length === 0) return;
  if (hasStore) await redis(...picks.map((p) => ['HSET', hashOf(p.dateKey.slice(0, 7)), keyOf(p), JSON.stringify(p)]));
  else {
    for (const p of picks) localPicks().set(keyOf(p), p);
    writeSaved(FILE, [...localPicks().values()]);
  }
}

/** Looks for the result of a match and marks its picks. The ones still without a result are left out. */
async function settleMatch(picks: HistoryPick[]): Promise<HistoryPick[]> {
  const { sport, leagueSlug, matchId, startsAt } = picks[0];
  const isTooOld = Date.now() - startsAt > GIVE_UP_MS;
  const statusOf =
    sport === 'nba'
      ? await fetchNbaRecord(matchId).then((r) => (p: HistoryPick) => (r && p.selection.kind === 'nba' ? settleNba(p.selection, r) : null))
      : await fetchRecord(leagueSlug, matchId).then((r) => (p: HistoryPick) =>
          !r || p.selection.kind === 'nba' ? null : r.beyond90 ? ('VOID' as const) : settlePick(p.selection, r));
  return picks.flatMap((p) => {
    const status = statusOf(p) ?? (isTooOld ? ('VOID' as const) : null);
    return status ? [{ ...p, status }] : [];
  });
}

/** Marks some of the finished matches. isPartial: there are more, and it is worth asking again. */
async function settle(all: HistoryPick[]): Promise<{ picks: HistoryPick[]; isPartial: boolean }> {
  const due = new Map<string, HistoryPick[]>();
  for (const p of all) {
    if (p.status === 'PENDING' && Date.now() - p.startsAt > OVER_MS) due.set(p.matchId, [...(due.get(p.matchId) || []), p]);
  }
  const groups = [...due.values()].sort((a, b) => b[0].startsAt - a[0].startsAt);
  const answers = await Promise.allSettled(groups.slice(0, SETTLE_AT_ONCE).map(settleMatch));
  const failed = answers.filter((a): a is PromiseRejectedResult => a.status === 'rejected');
  if (failed.length) console.error(`History: ${failed.length} results not loaded:`, String(failed[0].reason));
  const settled = answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []));
  await savePicks(settled);
  const news = new Map(settled.map((p) => [keyOf(p), p]));
  return {
    picks: all.map((p) => news.get(keyOf(p)) || p),
    isPartial: groups.length > SETTLE_AT_ONCE && settled.length > 0 && !failed.some((f) => f.reason instanceof EspnPausedError),
  };
}

export async function fetchPickHistory(): Promise<HistoryAnswer> {
  const { picks, isPartial } = await settle(await loadPicks());
  picks.sort((a, b) => b.startsAt - a.startsAt || a.matchId.localeCompare(b.matchId));
  const of = (kind: HistoryKind, sport: HistoryFilter) => picks.filter((p) => p.kind === kind && (sport === 'all' || p.sport === sport));
  const summaries = (kind: HistoryKind) => ({
    all: summarizeHistory(of(kind, 'all')), football: summarizeHistory(of(kind, 'football')), nba: summarizeHistory(of(kind, 'nba')),
  });
  return {
    isKept: hasStore,
    since: picks.at(-1)?.dateKey ?? null,
    summaries: { value: summaries('value'), likely: summaries('likely') },
    picks: (['value', 'likely'] as const).flatMap((k) => (['football', 'nba'] as const).flatMap((s) => RESULT_GROUPS.flatMap((g) => of(k, s).filter((p) => g.statuses.includes(p.status)).slice(0, LISTED)))),
    isPartial,
  };
}
