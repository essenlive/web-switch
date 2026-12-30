import type { CommunityScore } from '@/lib/scoreEvent';

// One solved grid of a player: what the standings are computed from, shown as the detail of a row
export interface GridResult {
  url: string;
  rank: number;    // ties share their average rank
  players: number; // players who solved this grid
  p: number;       // (rank - 0.5) / players
  moves: number;
  tries?: number;
}

export interface Standing {
  pubkey: string; nickname: string;
  score: number; golds: number;
  meanRank: number; meanMoves: number;
  meanTries: number | null; // null if no grid has a known number of tries
  grids: GridResult[];
}

// Shrunken average rank over a set of grids. Per grid, among the players who solved it: p = (rank - 0.5) / N, ties share
// their average rank (1st of 3 and 1st of 200 compare, a lone player gets a neutral 0.5). A player's mean p is pulled towards
// 0.5 by M imaginary average results, so one lucky win does not beat a long consistent record.
// M is fixed so a player is scored the same way in every scope (only the competitors change).
export const M = 5;
// Below this many grids an average says little: those players are listed after the others when sorting by an average
export const MIN_GRIDS = 5;

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
export const knownTries = (grids: GridResult[]) => grids.flatMap(g => g.tries ? [g.tries] : []);

export function standings(scores: CommunityScore[], urls: string[]): Standing[] {
  const by = new Map<string, { pubkey: string; nickname: string; golds: number; grids: GridResult[] }>();
  for (const url of urls) {
    const won = scores.filter(s => s.url === url && s.won).sort((a, b) => a.rank - b.rank);
    for (const s of won) {
      const first = won.findIndex(o => o.rank === s.rank), last = won.findLastIndex(o => o.rank === s.rank);
      const rank = (first + last) / 2 + 1;
      const e = by.get(s.pubkey) ?? { pubkey: s.pubkey, nickname: s.nickname, golds: 0, grids: [] };
      e.grids.push({ url, rank, players: won.length, p: (rank - 0.5) / won.length, moves: s.score, tries: s.tries });
      if (first === 0) e.golds++;
      by.set(s.pubkey, e);
    }
  }
  return sortStandings([...by.values()].map(e => {
    const tries = knownTries(e.grids);
    const sum = e.grids.reduce((a, g) => a + g.p, 0);
    return {
      ...e,
      score: Math.round(100 * (1 - (sum + M * 0.5) / (e.grids.length + M))),
      meanRank: mean(e.grids.map(g => g.rank)),
      meanMoves: mean(e.grids.map(g => g.moves)),
      meanTries: tries.length ? mean(tries) : null,
    };
  }), 'score');
}

export type SortKey = 'score' | 'golds' | 'meanRank' | 'meanMoves' | 'meanTries';

// Whether a player has enough grids for this stat to be compared
export const isRanked = (s: Standing, key: SortKey) =>
  key === 'score' || key === 'golds' || (key === 'meanTries' ? knownTries(s.grids).length : s.grids.length) >= MIN_GRIDS;

export function sortStandings(rows: Standing[], key: SortKey): Standing[] {
  // higher is better for score and golds, lower for the averages
  const value = (s: Standing) => key === 'score' || key === 'golds' ? -s[key] : s[key] ?? Infinity;
  return [...rows].sort((a, b) =>
    Number(isRanked(b, key)) - Number(isRanked(a, key))
    || (value(a) === value(b) ? 0 : value(a) - value(b))
    || b.score - a.score || b.golds - a.golds || b.grids.length - a.grids.length);
}
