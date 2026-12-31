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
  attempts: 'localAttempts', // { [gridUrl]: tries no device can claim (counted before counters were per device), 0 = unknown }
  deviceTries: 'localDeviceTries', // { [gridUrl]: { [deviceId]: tries counted by that device } }
  triesSent: 'localTriesSent', // { [gridUrl]: what the relays already have from this device }
  device: 'switch-device', // random id of this install, never transferred with the key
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
}

function setEntry(key: string, url: string, value: unknown, store: Store) {
  const all = read<unknown>(key, store);
  if (value === undefined) delete all[url]; else all[url] = value;
  store.setItem(key, JSON.stringify(all));
}

export function getDeviceId(store: Store = localStorage): string {
  let id = store.getItem(STORAGE_KEYS.device);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
    store.setItem(STORAGE_KEYS.device, id);
  }
  return id;
}

// What one device reports about a grid: its own tries, and the older ones no device can claim
export interface TriesReport { device: string; n: number; base?: number }

// Tries known for a grid from the reports of its devices. Own counters add up, `base` is shared history: the largest wins.
export const sumTries = (reports: TriesReport[]) =>
  Math.max(0, ...reports.map(r => r.base ?? 0)) + reports.reduce((a, r) => a + r.n, 0);

const counters = (url: string, store: Store) => read<Record<string, number>>(STORAGE_KEYS.deviceTries, store)[url] ?? {};
const counted = (url: string, store: Store) =>
  (read<number>(STORAGE_KEYS.attempts, store)[url] ?? 0) + Object.values(counters(url, store)).reduce((a, n) => a + n, 0);
const recordTries = (url: string, store: Store) => read<number>(STORAGE_KEYS.highscoreTries, store)[url] ?? 0;

// Tries of this grid on every device heard of, undefined if unknown: the grid had a record before tries were counted.
export function readAttempts(url: string, store: Store = localStorage): number | undefined {
  const base = read<number>(STORAGE_KEYS.attempts, store)[url];
  if (base === 0) return undefined;
  const record = recordTries(url, store);
  if (base === undefined && !record && !Object.keys(counters(url, store)).length && readBest(url, store) !== null) return undefined;
  return Math.max(counted(url, store), record);
}

// A record from another device may know of more tries than the counters here: keep them in the shared history
function settle(url: string, store: Store) {
  const gap = recordTries(url, store) - counted(url, store);
  if (gap > 0) setEntry(STORAGE_KEYS.attempts, url, (read<number>(STORAGE_KEYS.attempts, store)[url] ?? 0) + gap, store);
}

// Counts a new try of this grid (call it at the first accepted move) and returns the total, undefined if unknown.
export function startAttempt(url: string, store: Store = localStorage): number | undefined {
  if (readAttempts(url, store) === undefined) return undefined;
  settle(url, store);
  const id = getDeviceId(store);
  const all = counters(url, store);
  setEntry(STORAGE_KEYS.deviceTries, url, { ...all, [id]: (all[id] ?? 0) + 1 }, store);
  return readAttempts(url, store);
}

// Takes in the counters published by the other devices of this identity. Counters only go up, so the largest is the newest.
export function mergeTries(url: string, reports: TriesReport[], store: Store = localStorage) {
  if (!reports.length) return;
  const all = counters(url, store);
  for (const r of reports) if (r.n > 0) all[r.device] = Math.max(r.n, all[r.device] ?? 0);
  if (Object.keys(all).length) setEntry(STORAGE_KEYS.deviceTries, url, all, store);
  const base = read<number>(STORAGE_KEYS.attempts, store)[url];
  const remote = Math.max(0, ...reports.map(r => r.base ?? 0));
  if (base !== 0 && remote > (base ?? 0)) setEntry(STORAGE_KEYS.attempts, url, remote, store); // unknown stays unknown
}

// The reports this device still has to publish
export function pendingTries(store: Store = localStorage): (TriesReport & { url: string; signature: string })[] {
  const device = getDeviceId(store);
  const bases = read<number>(STORAGE_KEYS.attempts, store);
  const urls = new Set([...Object.keys(bases), ...Object.keys(read(STORAGE_KEYS.deviceTries, store))]);
  const sent = read<string>(STORAGE_KEYS.triesSent, store);
  return [...urls].flatMap(url => {
    const n = counters(url, store)[device] ?? 0;
    const base = bases[url] || undefined;
    const signature = `${n}:${base ?? 0}`;
    return (n || base) && sent[url] !== signature ? [{ url, device, n, base, signature }] : [];
  });
}

export const markTriesSent = (url: string, signature: string, store: Store = localStorage) =>
  setEntry(STORAGE_KEYS.triesSent, url, signature, store);

// Every (grid, device) this install has a counter for
export const triesKeys = (store: Store = localStorage) => {
  const own = getDeviceId(store);
  const urls = new Set([...Object.keys(read(STORAGE_KEYS.attempts, store)), ...Object.keys(read(STORAGE_KEYS.deviceTries, store))]);
  return [...urls].flatMap(url => [...new Set([own, ...Object.keys(counters(url, store))])].map(device => ({ url, device })));
};

// Sets or clears the note of the current record
export function setMessage(url: string, message: string | undefined, store: Store = localStorage) {
  setEntry(STORAGE_KEYS.highscoreMessages, url, message || undefined, store);
}

// The tries stay: removing a record must not reset the count.
export function removeHighscore(url: string, store: Store = localStorage) {
  // a record from before the count: once removed, the grid must not look new
  if (readBest(url, store) !== null) {
    if (readAttempts(url, store) === undefined) setEntry(STORAGE_KEYS.attempts, url, 0, store);
    else settle(url, store);
  }
  for (const key of [STORAGE_KEYS.highscores, STORAGE_KEYS.highscoreInputs, STORAGE_KEYS.highscoreMessages, STORAGE_KEYS.highscoreTries]) {
    setEntry(key, url, undefined, store);
  }
}

// Forgets the whole profile on this device. The next visit starts with a fresh key.
export function wipeProfile(store: Store = localStorage) {
  Object.values(STORAGE_KEYS).forEach(k => store.removeItem(k));
}
