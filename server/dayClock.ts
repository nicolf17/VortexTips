// Keeps the picks of today and tomorrow ready before anybody asks. The clock calls every two minutes and each call does
// one thing, the most overdue: the free plans leave room for little work each time.
import { fetchDayTrends } from './dayTrendsService.ts';
import { fetchNbaDayPicks } from './nbaService.ts';
import { readTable, writeRow } from './sharedCache.ts';

const MINUTE = 60 * 1000;
const TURNS = 'day_turns';
const LOADERS = { football: fetchDayTrends, nba: fetchNbaDayPicks };
const dayKey = (offset: number) => new Date(Date.now() + offset * 24 * 60 * MINUTE).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

interface Turn {
  at: number;
  /** When it is worth looking again. */
  next: number;
}

/** What it prepared, or null when nothing was due. */
export async function prepareNext(until: number): Promise<string | null> {
  const turns = new Map(await readTable<Turn>(TURNS));
  const due = (['football', 'nba'] as const)
    .flatMap((sport) => [0, 1].map((day) => ({ sport, day, name: `${sport}:${dayKey(day)}` })))
    .map((t) => ({ ...t, next: turns.get(t.name)?.next ?? 0 }))
    .filter((t) => t.next <= Date.now())
    .sort((a, b) => a.next - b.next)[0];
  if (!due) return null;

  const at = Date.now();
  let wait = 10 * MINUTE; // after a failure
  try {
    const load = () => LOADERS[due.sport](dayKey(due.day));
    let answer = await load();
    while (answer.isPartial && Date.now() < until) answer = await load();
    // Unfinished: it goes on in the next call. Nothing left to play: only a look now and then
    wait = answer.isPartial ? 0 : answer.upcoming === 0 ? 120 * MINUTE : (due.day === 0 ? 15 : 60) * MINUTE;
  } catch (err) {
    console.error(`${due.name} not prepared:`, String(err));
  }
  await writeRow(TURNS, due.name, { at, next: at + wait } satisfies Turn, 3 * 24 * 3600);
  return due.name;
}
