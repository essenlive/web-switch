'use client'

import { useCommunity } from '@/hooks/useCommunity';
import { useCommunityScores } from '@/hooks/useCommunityScores';

// The message left by the number one of my community (me and the friends I follow) on this grid, if they left one.
// Never shows words from people outside the community: following is each player's choice.
export function CommunityMessage({ url }: { url: string }) {
  const { nickname, following, myPubkey } = useCommunity();
  const authors = [...(nickname && myPubkey ? [myPubkey] : []), ...following.map(f => f.pubkey)];
  const first = useCommunityScores([url], authors).scores.find(s => s.url === url);
  if (!first?.message) return null;
  const name = following.find(f => f.pubkey === first.pubkey)?.label ?? first.nickname;
  return (
    <p className="text-lg font-bold leading-snug break-words my-2">
      <span className="text-muted-foreground">{name}</span> - {first.message}
    </p>
  );
}
