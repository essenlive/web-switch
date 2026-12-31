import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS, getDeviceId, loadHighscores, markTriesSent, mergeTries, pendingTries, readAttempts, sumTries, removeHighscore, saveHighscore, startAttempt, wipeProfile } from '@/lib/profile';

const fakeStore = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};
const daily = '?s=20260101&cs=6x8';
const timed = '?s=20260101&cs=6x8&t=true';

const seed = () => fakeStore({
  [STORAGE_KEYS.highscores]: JSON.stringify({ [daily]: 12, [timed]: 5004, '?s=x&cs=6x8': null }),
  [STORAGE_KEYS.highscoreInputs]: JSON.stringify({ [daily]: ['up', 'left'], [timed]: { inputs: ['up'], times: [900] } }),
  [STORAGE_KEYS.community]: '{"nickname":"bob","following":[]}',
  [STORAGE_KEYS.key]: 'abc',
});

describe('profile storage', () => {
  it('lists highscores with their moves and mode, skipping empty ones', () => {
    expect(loadHighscores(seed())).toEqual([
      { url: daily, rank: 12, mode: 'daily', inputs: ['up', 'left'], times: undefined },
      { url: timed, rank: 5004, mode: 'time', inputs: ['up'], times: [900] },
    ]);
  });
  it('removes one highscore and its moves only', () => {
    const s = seed();
    removeHighscore(daily, s);
    expect(loadHighscores(s).map(h => h.url)).toEqual([timed]);
    expect(s.m.get(STORAGE_KEYS.community)).toBeDefined();
  });
  it('keeps the message with its record, and a new record drops it', () => {
    const s = seed();
    saveHighscore(daily, 10, ['up'], 'first!', s);
    expect(loadHighscores(s).find(h => h.url === daily)?.message).toBe('first!');
    saveHighscore(daily, 8, ['up'], undefined, s);
    expect(loadHighscores(s).find(h => h.url === daily)?.message).toBeUndefined();
    saveHighscore(daily, 7, ['up'], 'again', s);
    removeHighscore(daily, s);
    expect(JSON.parse(s.m.get(STORAGE_KEYS.highscoreMessages)!)).toEqual({});
  });
  it('wipes everything', () => {
    const s = seed();
    wipeProfile(s);
    expect(s.m.size).toBe(0);
    expect(loadHighscores(s)).toEqual([]);
  });
});

describe('tries', () => {
  const grid = '?s=new&cs=6x8';
  it('counts tries and freezes them with the record', () => {
    const s = seed();
    expect(startAttempt(grid, s)).toBe(1);
    expect(startAttempt(grid, s)).toBe(2);
    saveHighscore(grid, 12, ['up'], undefined, s, 2);
    expect(startAttempt(grid, s)).toBe(3);
    expect(loadHighscores(s).find(h => h.url === grid)?.tries).toBe(2);
  });
  it('is not reset by removing the record', () => {
    const s = seed();
    startAttempt(grid, s);
    saveHighscore(grid, 12, ['up'], undefined, s, 1);
    removeHighscore(grid, s);
    expect(startAttempt(grid, s)).toBe(2);
  });
  it('is unknown for a record made before the count, even once removed', () => {
    const s = seed();
    expect(startAttempt(daily, s)).toBeUndefined();
    removeHighscore(daily, s);
    expect(startAttempt(daily, s)).toBeUndefined();
  });
});

describe('tries across devices', () => {
  const grid = '?s=new&cs=6x8';
  // what one device publishes and the other takes in
  const send = (from: ReturnType<typeof fakeStore>, to: ReturnType<typeof fakeStore>) => mergeTries(grid, pendingTries(from), to);

  it('adds up the counters of each device, however often they are synced', () => {
    const phone = fakeStore(), laptop = fakeStore();
    startAttempt(grid, phone); startAttempt(grid, phone);
    startAttempt(grid, laptop);
    send(phone, laptop); send(laptop, phone); send(phone, laptop);
    expect(readAttempts(grid, phone)).toBe(3);
    expect(readAttempts(grid, laptop)).toBe(3);
    expect(startAttempt(grid, laptop)).toBe(4);
  });
  it('does not count twice the history that two devices already shared', () => {
    const old = () => fakeStore({ [STORAGE_KEYS.attempts]: JSON.stringify({ [grid]: 5 }) });
    const phone = old(), laptop = old();
    startAttempt(grid, phone);
    send(phone, laptop);
    expect(readAttempts(grid, laptop)).toBe(6);
  });
  it('counts on top of the tries of a record brought from another device', () => {
    const s = fakeStore();
    saveHighscore(grid, 12, ['up'], undefined, s, 5);
    expect(readAttempts(grid, s)).toBe(5);
    expect(startAttempt(grid, s)).toBe(6);
  });
  it('publishes only what changed', () => {
    const s = fakeStore();
    startAttempt(grid, s);
    const [report] = pendingTries(s);
    expect(report).toMatchObject({ url: grid, device: getDeviceId(s), n: 1 });
    markTriesSent(grid, report.signature, s);
    expect(pendingTries(s)).toEqual([]);
    startAttempt(grid, s);
    expect(pendingTries(s)).toHaveLength(1);
  });
  it('keeps the largest shared history of the reports', () => {
    expect(sumTries([{ device: 'a', n: 2, base: 5 }, { device: 'b', n: 1, base: 3 }])).toBe(8);
  });
});
