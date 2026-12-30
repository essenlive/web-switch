'use client'

import { useState } from 'react';
import { nip19 } from 'nostr-tools';
import { ChevronDown, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCommunity } from '@/hooks/useCommunity';
import { useCommunityScores } from '@/hooks/useCommunityScores';
import { dayUrl } from '@/components/scoreCalendar';
import { M, MIN_GRIDS, isRanked, sortStandings, standings, type SortKey, type Standing } from '@/lib/standings';

const WINDOW = 30;
const iconBtn = 'inline-flex shrink-0 cursor-pointer rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const MODES = [{ id: 'daily', label: 'Daily', suffix: '' }, { id: 'time', label: 'Time challenge', suffix: '&t=true' }];

const num = (n: number | null, digits = 1) => n === null ? '?' : n.toFixed(digits);
const STATS: { key: SortKey; label: string; name: string; show: (r: Standing) => string }[] = [
  { key: 'score', label: 'Score', name: 'score', show: r => String(r.score) },
  { key: 'golds', label: '1st', name: 'first places', show: r => String(r.golds) },
  { key: 'meanRank', label: 'Rank', name: 'average rank', show: r => num(r.meanRank) },
  { key: 'meanMoves', label: 'Moves', name: 'average moves', show: r => num(r.meanMoves) },
  { key: 'meanTries', label: 'Tries', name: 'average tries', show: r => num(r.meanTries) },
];

// The last 30 days up to today (YYYY-MM-DD), newest first
const lastDays = (today: string) => Array.from({ length: WINDOW }, (_, i) => {
  const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - i);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});

// The daily seed of a grid url (YYYYMMDD) as DD/MM
const dayOf = (url: string) => { const s = new URLSearchParams(url).get('s') ?? ''; return `${s.slice(6)}/${s.slice(4, 6)}`; };

// The intermediate results behind a row
function Detail({ row }: { row: Standing }) {
  const n = row.grids.length;
  const sum = row.grids.reduce((a, g) => a + g.p, 0);
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3 text-sm font-normal">
      <table className="w-full text-right tabular-nums">
        <thead className="text-muted-foreground">
          <tr><th className="text-left font-normal">Day</th><th className="font-normal">Rank</th><th className="font-normal">Moves</th><th className="font-normal">Tries</th><th className="font-normal">p</th></tr>
        </thead>
        <tbody>
          {row.grids.map(g => (
            <tr key={g.url}>
              <td className="text-left">{dayOf(g.url)}</td>
              <td>{g.rank === null ? 'lost' : `${g.rank} / ${g.players}`}</td>
              <td>{g.moves}</td>
              <td>{g.tries ?? '?'}</td>
              <td>{g.p.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>p = (rank - 0.5) / players, lower is better. A lost grid counts 1. Sum of p over {n} {n === 1 ? 'grid' : 'grids'}: {sum.toFixed(2)}.</p>
      <p className="tabular-nums">Score = 100 × (1 - ({sum.toFixed(2)} + {M} × 0.5) / ({n} + {M})) = <strong>{row.score}</strong></p>
      <p className="text-muted-foreground">The {M} × 0.5 counts as {M} average results, so that one lucky win does not top the list.</p>
    </div>
  );
}

export function Standings({ today, world, header }: { today: string; world: boolean; header?: React.ReactNode }) {
  const { nickname, following, myPubkey, addFollowing, removeFollowing } = useCommunity();
  const [mode, setMode] = useState(MODES[0]);
  const [sort, setSort] = useState<SortKey>('score');
  const [open, setOpen] = useState<string | null>(null);
  const urls = today ? lastDays(today).map(d => dayUrl(d, mode.suffix)) : [];
  const authors = world ? null : [...(nickname && myPubkey ? [myPubkey] : []), ...following.map(f => f.pubkey)];
  const { scores, isLoading } = useCommunityScores(urls, authors);
  const rows = sortStandings(standings(scores, urls), sort);
  const average = sort !== 'score' && sort !== 'golds';

  return (
    <div className="flex flex-col gap-3 p-4 bg-background rounded-lg">
      {header}
      <div role="group" aria-label="Standings mode" className="flex flex-wrap gap-2">
        {MODES.map(m => (
          <Button key={m.id} className="h-11" variant={mode.id === m.id ? 'default' : 'outline'} aria-pressed={mode.id === m.id} onClick={() => setMode(m)}>{m.label}</Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Last {WINDOW} days. A first place needs another solver. Pick a column to sort, pick a player to see the calculation.</p>
      {isLoading ? <p>Loading…</p> : rows.length === 0 ? <p>No scores in the last {WINDOW} days.</p> : (
        <>
          <div role="group" aria-label="Sort the standings" className="grid grid-cols-5 gap-1">
            {STATS.map(s => (
              <Button key={s.key} className="h-11 px-1" variant={sort === s.key ? 'default' : 'outline'} aria-pressed={sort === s.key} aria-label={`Sort by ${s.name}`} onClick={() => setSort(s.key)}>{s.label}</Button>
            ))}
          </div>
          {average && <p className="text-xs text-muted-foreground">Averages are ranked from {MIN_GRIDS} grids{sort === 'meanTries' ? ' with a known number of tries' : ''}; the others come after, without a place.</p>}
          <ol className="flex flex-col gap-2">
            {rows.slice(0, 20).map((r, i) => {
              const mine = r.pubkey === myPubkey;
              const friend = following.find(f => f.pubkey === r.pubkey);
              const name = friend?.label ?? r.nickname;
              const expanded = open === r.pubkey;
              return (
                <li key={r.pubkey} className={`flex flex-col gap-1 ${mine ? 'font-bold' : ''}`}>
                  <div className="flex items-center gap-1 min-w-0">
                    <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.pubkey)} className="flex min-w-0 grow cursor-pointer items-center gap-1 rounded-sm py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="truncate">{isRanked(r, sort) ? `${i + 1}.` : '-'} {name}</span>
                      <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted-foreground ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    {!mine && (friend ? (
                      <button type="button" aria-label={`Remove ${friend.label} from my community`} title="Remove from my community" onClick={() => removeFollowing(r.pubkey)} className={iconBtn + ' hover:text-destructive'}><UserMinus size={16} /></button>
                    ) : (
                      <button type="button" aria-label={`Add ${r.nickname} to my community`} title="Add to my community" onClick={() => addFollowing(`${r.nickname}:${nip19.npubEncode(r.pubkey)}`)} className={iconBtn}><UserPlus size={16} /></button>
                    ))}
                  </div>
                  <dl className="grid grid-cols-5 gap-1 text-center tabular-nums">
                    {STATS.map(s => (
                      <div key={s.key} className={sort === s.key ? 'rounded-sm bg-muted' : 'text-muted-foreground'}>
                        <dt className="sr-only">{s.name}</dt>
                        <dd>{s.show(r)}</dd>
                      </div>
                    ))}
                  </dl>
                  {expanded && <Detail row={r} />}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
