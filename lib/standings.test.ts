import { expect, it } from 'vitest';
import { sortStandings, standings, type SortKey } from '@/lib/standings';
import type { CommunityScore } from '@/lib/scoreEvent';

const sc = (pubkey: string, url: string, rank: number, won = true): CommunityScore =>
  ({ pubkey, nickname: pubkey, url, score: rank, won, rank, timestamp: 0, inputs: [] });

it('a long consistent record beats one lucky win', () => {
  const urls = Array.from({ length: 10 }, (_, i) => `?s=${i}`);
  const scores = [sc('lucky', urls[0], 5)];
  for (const u of urls) scores.push(sc('steady', u, 6), sc('x', u, 9), sc('y', u, 10));
  scores.push(sc('x', urls[0], 9));
  const r = standings(scores, urls);
  expect(r[0].pubkey).toBe('steady');
  expect(r.find(e => e.pubkey === 'steady')!.golds).toBe(9);
});

it('counts ties, a lost grid is a last place', () => {
  const r = standings([sc('a', '?s=1', 5), sc('b', '?s=1', 5), sc('c', '?s=1', 3000, false)], ['?s=1']);
  expect(r.map(e => e.pubkey)).toEqual(['a', 'b', 'c']);
  expect(r[0].golds).toBe(1);
  const c = r[2];
  expect([c.solved, c.meanRank, c.meanMoves, c.grids[0].p]).toEqual([0, null, null, 1]);
  expect(c.score).toBe(42); // 100 * (1 - (1 + 2.5) / 6)
});

it('gives no first place without another solver, and leaves out a grid nobody solved', () => {
  const r = standings([sc('a', '?s=1', 5), sc('b', '?s=1', 3000, false), sc('a', '?s=2', 3000, false)], ['?s=1', '?s=2']);
  expect(r.map(e => [e.pubkey, e.golds, e.grids.length])).toEqual([['a', 0, 1], ['b', 0, 1]]);
});

it('keeps the per grid detail the score is computed from', () => {
  const urls = ['?s=1', '?s=2', '?s=3'];
  const scores = urls.flatMap(u => [sc('a', u, 5), sc('b', u, 6), sc('c', u, 7)]);
  scores[0].tries = 3;
  const [a] = standings(scores, urls);
  expect(a.grids.map(g => [g.rank, g.players])).toEqual([[1, 3], [1, 3], [1, 3]]);
  expect(a.score).toBe(63); // 100 * (1 - (0.5 + 5 * 0.5) / 8)
  expect([a.meanRank, a.meanMoves, a.meanTries]).toEqual([1, 5, 3]);
});

it('sorts by any stat, averages from too few grids last', () => {
  const urls = Array.from({ length: 5 }, (_, i) => `?s=${i}`);
  const scores = urls.flatMap(u => [sc('slow', u, 9), sc('fast', u, 8)]);
  scores.forEach(s => { s.tries = s.pubkey === 'slow' ? 1 : 4; });
  scores.push(sc('once', urls[0], 2));
  const rows = standings(scores, urls);
  const order = (key: SortKey) => sortStandings(rows, key).map(r => r.pubkey);
  expect(order('meanMoves')).toEqual(['fast', 'slow', 'once']);
  expect(order('meanTries')).toEqual(['slow', 'fast', 'once']);
  expect(order('golds')).toEqual(['fast', 'once', 'slow']);
});
