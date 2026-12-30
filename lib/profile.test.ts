import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS, loadHighscores, removeHighscore, saveHighscore, startAttempt, wipeProfile } from '@/lib/profile';

const fakeStore = (init: Record<string, string>) => {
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
