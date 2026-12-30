'use client'

import { useState } from 'react';
import { nip19 } from 'nostr-tools';
import { CircleHelp, UserMinus, UserPlus, X } from 'lucide-react';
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
    <div className="flex flex-col gap-2 text-sm">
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

// A native modal: focus trap and Escape come with it
function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <dialog ref={d => { if (d && !d.open) d.showModal(); }} aria-label={title} onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}
      className="m-auto max-h-[85dvh] w-[min(24rem,calc(100vw-2rem))] rounded-lg border bg-background p-0 text-foreground backdrop:bg-black/60">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate text-lg font-bold">{title}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className={iconBtn}><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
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
  const shown = rows.find(r => r.pubkey === open);
  const shownFriend = following.find(f => f.pubkey === shown?.pubkey);

  return (
    <div className="flex flex-col gap-3 p-4 bg-background rounded-lg">
      {header}
      <div role="group" aria-label="Standings mode" className="flex flex-wrap gap-2">
        {MODES.map(m => (
          <Button key={m.id} className="h-11" variant={mode.id === m.id ? 'default' : 'outline'} aria-pressed={mode.id === m.id} onClick={() => setMode(m)}>{m.label}</Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Last {WINDOW} days. A first place needs another solver. Pick a column to sort, ? to see the calculation.</p>
      {isLoading ? <p>Loading…</p> : rows.length === 0 ? <p>No scores in the last {WINDOW} days.</p> : (
        <>
          {average && <p className="text-xs text-muted-foreground">Averages are ranked from {MIN_GRIDS} grids{sort === 'meanTries' ? ' with a known number of tries' : ''}; the others come after, without a place.</p>}
          <table className="w-full table-fixed text-sm tabular-nums">
            <thead>
              <tr className="border-b">
                <th scope="col" className="text-left font-normal text-muted-foreground">Player</th>
                {STATS.map(s => (
                  <th key={s.key} scope="col" aria-sort={sort !== s.key ? undefined : s.key === 'score' || s.key === 'golds' ? 'descending' : 'ascending'} className={`w-[13%] p-0 ${sort === s.key ? 'bg-muted' : ''}`}>
                    <button type="button" title={`Sort by ${s.name}`} onClick={() => setSort(s.key)} className={`h-11 w-full cursor-pointer rounded-sm text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${sort === s.key ? 'font-bold' : 'font-normal text-muted-foreground'}`}>{s.label}</button>
                  </th>
                ))}
                <th scope="col" className="w-7"><span className="sr-only">Calculation</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 20).map((r, i) => {
                const name = following.find(f => f.pubkey === r.pubkey)?.label ?? r.nickname;
                return (
                  <tr key={r.pubkey} className={`h-11 border-b last:border-0 ${r.pubkey === myPubkey ? 'font-bold' : ''}`}>
                    <th scope="row" className="truncate text-left [font-weight:inherit]" title={name}>{isRanked(r, sort) ? `${i + 1}.` : '-'} {name}</th>
                    {STATS.map(s => <td key={s.key} className={`text-center ${sort === s.key ? 'bg-muted' : ''}`}>{s.show(r)}</td>)}
                    <td className="text-right">
                      <button type="button" aria-label={`How ${name} is scored`} onClick={() => setOpen(r.pubkey)} className={iconBtn}><CircleHelp size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown && (
            <Popup title={shownFriend?.label ?? shown.nickname} onClose={() => setOpen(null)}>
              <Detail row={shown} />
              {shown.pubkey !== myPubkey && (shownFriend ? (
                <Button variant="outline" className="h-11" onClick={() => removeFollowing(shown.pubkey)}><UserMinus /> Remove from my community</Button>
              ) : (
                <Button variant="outline" className="h-11" onClick={() => addFollowing(`${shown.nickname}:${nip19.npubEncode(shown.pubkey)}`)}><UserPlus /> Add to my community</Button>
              ))}
            </Popup>
          )}
        </>
      )}
    </div>
  );
}
