'use client'

import { useState } from 'react';
import Link from 'next/link';
import { nip19 } from 'nostr-tools';
import { ChevronRight, Clapperboard, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCommunity } from '@/hooks/useCommunity';
import { useCommunityScores, useCommunityTries } from '@/hooks/useCommunityScores';
import { formatRank, type CommunityScore } from '@/lib/scoreEvent';
import { replayLink } from '@/lib/replay';
import { readAttempts } from '@/lib/profile';

// "record at try 3 of 12": the tries it took, then all of them so far. A record without a count has none at all.
function triesLabel(record: number | undefined, total: number | undefined) {
  if (!record) return '? tries';
  return total ? `record at try ${record} of ${Math.max(record, total)}` : `record at try ${record}`;
}

// relative z-10: stays clickable above the stretched link of a leaderboard that has an `href`
const iconBtn = 'relative z-10 inline-flex shrink-0 cursor-pointer rounded-sm p-2 -m-1 text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

// With `href`, the whole card leads there (a stretched link behind the scores; their own buttons and links stay usable)
export function Leaderboard({ url, all, isLoading, href, header }: { url: string; all: CommunityScore[]; isLoading: boolean; href?: string; header?: React.ReactNode }) {
  const { nickname, following, myPubkey, addFollowing, removeFollowing, removeHighscore } = useCommunity();
  const scores = all.filter(s => s.url === url);
  const tries = useCommunityTries(url);
  const [removedUrl, setRemovedUrl] = useState<string | null>(null); // the relays do not echo our own removal back

  return (
    <div className="relative flex flex-col gap-3 p-4 bg-background rounded-lg">
      {href && <Link href={href} aria-label="Open the leaderboard of this puzzle" className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />}
      {header}
      {!nickname && (
        <p><Link href="/community" className="relative z-10 underline font-bold">Pick a nickname</Link> to publish your scores.</p>
      )}
      {isLoading ? <p>Loading…</p> : scores.length === 0 ? <p>No scores for this grid yet.</p> : (
        <ol className="flex flex-col gap-1">
          {scores.filter(s => !(removedUrl === url && s.pubkey === myPubkey)).slice(0, 20).map((s, i) => {
            const mine = s.pubkey === myPubkey;
            const friend = following.find(f => f.pubkey === s.pubkey);
            // mine: the relays may lag behind this device
            const total = mine ? Math.max(tries[s.pubkey] ?? 0, readAttempts(url) ?? 0) : tries[s.pubkey];
            return (
              <li key={s.pubkey} className={`grid grid-cols-2 items-center gap-x-2 gap-y-0 ${mine ? 'font-bold' : ''}`}>
                <span className="flex items-center gap-1 min-w-0">
                  <span className="truncate">{i + 1}. {friend?.label ?? s.nickname}</span>
                  {!mine && (friend ? (
                    <button type="button" aria-label={`Remove ${friend.label} from my community`} title="Remove from my community" onClick={() => removeFollowing(s.pubkey)} className={iconBtn + ' hover:text-destructive'}>
                      <UserMinus size={16} />
                    </button>
                  ) : (
                    <button type="button" aria-label={`Add ${s.nickname} to my community`} title="Add to my community" onClick={() => addFollowing(`${s.nickname}:${nip19.npubEncode(s.pubkey)}`)} className={iconBtn + ' hover:text-foreground'}>
                      <UserPlus size={16} />
                    </button>
                  ))}
                </span>
                <span className="flex items-center justify-end gap-1">
                  <span className="text-right">
                    {formatRank(s.rank)}
                    <span className="block text-xs font-normal text-muted-foreground">{triesLabel(s.tries, total)}</span>
                  </span>
                  <Link href={replayLink({ query: url, moves: s.inputs, times: s.times })} aria-label={`Watch ${s.nickname}'s replay`} title="Watch the replay" className={iconBtn + ' hover:text-foreground'}>
                    <Clapperboard size={16} />
                  </Link>
                  {mine && (
                    <button type="button" aria-label="Remove my score" title="Remove my score" onClick={() => { removeHighscore(url); setRemovedUrl(url); }} className={iconBtn + ' hover:text-destructive'}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </span>
                {s.message && (mine || friend) && <p className="col-span-2 -mt-1 text-xs font-normal text-muted-foreground break-words">{s.message}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {href && <p aria-hidden className="flex items-center justify-end text-sm text-muted-foreground">Full leaderboard <ChevronRight size={16} /></p>}
    </div>
  );
}

// Self-contained version with its own My community / World toggle, for the end screen; it opens the puzzle's page on the leaderboard
export function ScopedLeaderboard({ url }: { url: string }) {
  const { nickname, following, myPubkey } = useCommunity();
  const [world, setWorld] = useState(false);
  const authors = world ? null : [...(nickname && myPubkey ? [myPubkey] : []), ...following.map(f => f.pubkey)];
  const { scores, isLoading } = useCommunityScores([url], authors);
  const header = <RankingHeader world={world} setWorld={setWorld} className="relative z-10" />;
  return <Leaderboard url={url} all={scores} isLoading={isLoading} href={`/leaderboard?u=${encodeURIComponent(url)}`} header={header} />;
}

// "Ranking" and the My community / World toggle: the top of every ranking block
export function RankingHeader({ world, setWorld, className = '' }: { world: boolean; setWorld: (w: boolean) => void; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <h2 className="text-xl font-bold">Ranking</h2>
      <div role="group" aria-label="Ranking scope" className="flex gap-1">
        <Button className="h-9" variant={world ? 'outline' : 'default'} aria-pressed={!world} onClick={() => setWorld(false)}>My community</Button>
        <Button className="h-9" variant={world ? 'default' : 'outline'} aria-pressed={world} onClick={() => setWorld(true)}>World</Button>
      </div>
    </div>
  );
}
