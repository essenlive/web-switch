import type { CommunityScore } from '@/lib/scoreEvent';

// One grid of a player, solved or lost: what the standings are computed from, shown as the detail of a row
export interface GridResult {
  url: string;
  rank: number | null; // ties share their average rank, null if lost
  players: number; // players who solved this grid
  p: number;       // (rank - 0.5) / players, 1 if lost
  moves: number;
  tries?: number;
}

export interface Standing {
  pubkey: string; nickname: string;
  score: number; golds: number;
  solved: number;
  meanRank: number | null; meanMoves: number | null; // over the solved grids, null if none
  meanTries: number | null; // null if no grid has a known number of tries
  grids: GridResult[];
}

// Shrunken average rank over a set of grids. Per grid, among the players who solved it: p = (rank - 0.5) / N, ties share
// their average rank (1st of 3 and 1st of 200 compare, a lone player gets a neutral 0.5). A player's mean p is pulled towards
// 0.5 by M imaginary average results, so one lucky win does not beat a long consistent record.
// A lost grid (time challenge) is a last place, p = 1. A grid nobody solved compares no one and is left out.
// A first place needs at least one other player who solved the grid.
// M is fixed so a player is scored the same way in every scope (only the competitors change).
export const M = 5;
// Below this many grids an average says little: those players are listed after the others when sorting by an average
export const MIN_GRIDS = 5;

const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
export const knownTries = (grids: GridResult[]) => grids.flatMap(g => g.tries ? [g.tries] : []);

export function standings(scores: CommunityScore[], urls: string[]): Standing[] {
  const by = new Map<string, { pubkey: string; nickname: string; golds: number; grids: GridResult[] }>();
  for (const url of urls) {
    const all = scores.filter(s => s.url === url);
    const won = all.filter(s => s.won).sort((a, b) => a.rank - b.rank);
    if (won.length === 0) continue;
    for (const s of all) {
      const e = by.get(s.pubkey) ?? { pubkey: s.pubkey, nickname: s.nickname, golds: 0, grids: [] };
      const first = won.findIndex(o => o.rank === s.rank), last = won.findLastIndex(o => o.rank === s.rank);
      const rank = s.won ? (first + last) / 2 + 1 : null;
      e.grids.push({ url, rank, players: won.length, p: rank === null ? 1 : (rank - 0.5) / won.length, moves: s.score, tries: s.tries });
      if (s.won && first === 0 && won.length > 1) e.golds++;
      by.set(s.pubkey, e);
    }
  }
  return sortStandings([...by.values()].map(e => {
    const tries = knownTries(e.grids);
    const sum = e.grids.reduce((a, g) => a + g.p, 0);
    return {
      ...e,
      score: Math.round(100 * (1 - (sum + M * 0.5) / (e.grids.length + M))),
      solved: e.grids.filter(g => g.rank !== null).length,
      meanRank: mean(e.grids.flatMap(g => g.rank === null ? [] : [g.rank])),
      meanMoves: mean(e.grids.flatMap(g => g.rank === null ? [] : [g.moves])),
      meanTries: mean(tries),
    };
  }), 'score');
}

export type SortKey = 'score' | 'golds' | 'meanRank' | 'meanMoves' | 'meanTries';

// Whether a player has enough grids for this stat to be compared
export const isRanked = (s: Standing, key: SortKey) =>
  key === 'score' || key === 'golds' || (key === 'meanTries' ? knownTries(s.grids).length : s.solved) >= MIN_GRIDS;

export function sortStandings(rows: Standing[], key: SortKey): Standing[] {
  // higher is better for score and golds, lower for the averages
  const value = (s: Standing) => key === 'score' || key === 'golds' ? -s[key] : s[key] ?? Infinity;
  return [...rows].sort((a, b) =>
    Number(isRanked(b, key)) - Number(isRanked(a, key))
    || (value(a) === value(b) ? 0 : value(a) - value(b))
    || b.score - a.score || b.golds - a.golds || b.solved - a.solved);
}
