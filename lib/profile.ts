import { APP, modeOfUrl, type GameMode } from '@/lib/highscores';
import type { Direction } from '@/lib/switchMachine';

// Everything a player keeps on this device. The game page writes the highscores, the community code the rest.
export const STORAGE_KEYS = {
  community: `${APP}-community`, // nickname + friends
  key: `${APP}-key`,             // secret key: the identity that signs scores
  highscores: 'localHighscores', // { [gridUrl]: rank | null }
  highscoreInputs: 'localHighscoresInputs',
  highscoreMessages: 'localHighscoresMessages', // { [gridUrl]: note left with the record }
  highscoreTries: 'localHighscoresTries', // { [gridUrl]: tries it took to reach the record }
  attempts: 'localAttempts', // { [gridUrl]: tries so far, 0 = unknown }
};

export type Stored = Direction[] | { inputs: Direction[]; times: number[]; end?: number } | null;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Highscore {
  url: string;
  rank: number;
  mode: GameMode;
  inputs: Direction[] | null; // null if the moves were never stored (older records): no replay possible
  times?: number[];
  end?: number;
  message?: string; // the note left with this record
  tries?: number; // tries it took to reach this record, absent if unknown
}

const read = <T,>(key: string, store: Store): Record<string, T> => {
  try { return JSON.parse(store.getItem(key) || '{}') ?? {}; } catch { return {}; }
};

export function loadHighscores(store: Store = localStorage): Highscore[] {
  const ranks = read<number | null>(STORAGE_KEYS.highscores, store);
  const moves = read<Stored>(STORAGE_KEYS.highscoreInputs, store);
  const messages = read<string>(STORAGE_KEYS.highscoreMessages, store);
  const tries = read<number>(STORAGE_KEYS.highscoreTries, store);
  return Object.entries(ranks)
    .filter((e): e is [string, number] => !!e[0] && typeof e[1] === 'number')
    .map(([url, rank]) => {
      const m = moves[url];
      const inputs = Array.isArray(m) ? m : m?.inputs ?? null;
      return { url, rank, mode: modeOfUrl(url), inputs, times: Array.isArray(m) ? undefined : m?.times, end: Array.isArray(m) ? undefined : m?.end, message: messages[url], ...(tries[url] ? { tries: tries[url] } : {}) };
    });
}

export const readBest = (url: string, store: Store = localStorage): number | null =>
  read<number | null>(STORAGE_KEYS.highscores, store)[url] ?? null;

// A new personal best: the rank and the moves (with timestamps for timed games, which cannot be re-published without them).
// The note and the tries belong to the record: a new record without them drops the previous ones.
export function saveHighscore(url: string, rank: number, stored: Stored, message?: string, store: Store = localStorage, tries?: number) {
  for (const [key, value] of [[STORAGE_KEYS.highscores, rank], [STORAGE_KEYS.highscoreInputs, stored]] as const) {
    store.setItem(key, JSON.stringify({ ...read(key, store), [url]: value }));
  }
  setMessage(url, message, store);
  setEntry(STORAGE_KEYS.highscoreTries, url, tries, store);
  // a record brought from another device also brings its tries
  if (tries) setEntry(STORAGE_KEYS.attempts, url, Math.max(tries, read<number>(STORAGE_KEYS.attempts, store)[url] ?? 0), store);
}

function setEntry(key: string, url: string, value: unknown, store: Store) {
  const all = read<unknown>(key, store);
  if (value === undefined) delete all[url]; else all[url] = value;
  store.setItem(key, JSON.stringify(all));
}

// Counts a new try of this grid (call it at the first accepted move) and returns the total.
// Undefined if unknown: the grid had a record before tries were counted.
export function startAttempt(url: string, store: Store = localStorage): number | undefined {
  const count = readAttempts(url, store);
  if (count === undefined) return undefined;
  const next = count + 1;
  setEntry(STORAGE_KEYS.attempts, url, next, store);
  return next;
}

// Tries of this grid so far, undefined if unknown (same cases as startAttempt).
export function readAttempts(url: string, store: Store = localStorage): number | undefined {
  const count = read<number>(STORAGE_KEYS.attempts, store)[url];
  if (count === 0 || (count === undefined && readBest(url, store) !== null)) return undefined;
  return count ?? 0;
}

// Sets or clears the note of the current record
export function setMessage(url: string, message: string | undefined, store: Store = localStorage) {
  setEntry(STORAGE_KEYS.highscoreMessages, url, message || undefined, store);
}

// The tries stay: removing a record must not reset the count.
export function removeHighscore(url: string, store: Store = localStorage) {
  // a record from before the count: once removed, the grid must not look new
  if (readBest(url, store) !== null && read(STORAGE_KEYS.attempts, store)[url] === undefined) setEntry(STORAGE_KEYS.attempts, url, 0, store);
  for (const key of [STORAGE_KEYS.highscores, STORAGE_KEYS.highscoreInputs, STORAGE_KEYS.highscoreMessages, STORAGE_KEYS.highscoreTries]) {
    setEntry(key, url, undefined, store);
  }
}

// Forgets the whole profile on this device. The next visit starts with a fresh key.
export function wipeProfile(store: Store = localStorage) {
  Object.values(STORAGE_KEYS).forEach(k => store.removeItem(k));
}
