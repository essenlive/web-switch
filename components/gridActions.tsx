'use client'

import Link from 'next/link';
import { m } from 'motion/react';
import { Bot, Clapperboard, Play, Trophy, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { modeOfUrl } from '@/lib/highscores';
import { Records } from '@/components/records';
import { replayLink, type ReplayRequest } from '@/lib/replay';

export const playPath = (url: string) => `${modeOfUrl(url) === 'random' ? '/r' : '/g'}${url}`;

const ring = 'rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

// The one icon action of the screens that show a grid: same size, hover and focus ring everywhere.
// A link with `href`, a button with `onClick`. Square by default; `wide` shares the row with its siblings.
export function Action({ href, label, Icon, onClick, wide = false }: {
  href?: string; label: string; Icon: LucideIcon; onClick?: () => void; wide?: boolean;
}) {
  const cls = cn('flex shrink-0 aspect-square min-w-12', wide && 'grow basis-0 aspect-auto', ring);
  const face = (
    <m.span whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="grow flex justify-center items-center min-h-12 bg-background rounded-lg">
      <Icon aria-hidden />
    </m.span>
  );
  return href
    ? <Link href={href} aria-label={label} title={label} className={cls}>{face}</Link>
    : <button type="button" aria-label={label} title={label} onClick={onClick} className={cn(cls, 'cursor-pointer')}>{face}</button>;
}

// The doors out of a screen that shows a grid. `hide` drops the one you are on, `replay` adds the replay door,
// `children` (other actions of the screen) come first. Never render a second bar next to it: one screen state, one bar.
export function GridActions({ url, replay, hide = [], wide = false, children }: {
  url: string; replay?: ReplayRequest; hide?: ('play' | 'ranking' | 'solver')[]; wide?: boolean; children?: React.ReactNode;
}) {
  const items = [
    !hide.includes('play') && { href: playPath(url), label: 'Play this grid', Icon: Play },
    replay && replay.moves.length > 0 && { href: replayLink(replay), label: 'Watch the replay', Icon: Clapperboard },
    !hide.includes('ranking') && { href: `/leaderboard?u=${encodeURIComponent(url)}`, label: 'Leaderboard of this grid', Icon: Trophy },
    !hide.includes('solver') && { href: `/solver${url}`, label: 'Ask the solver', Icon: Bot },
  ].filter(Boolean) as { href: string; label: string; Icon: LucideIcon }[];
  return <>{children}{items.map(i => <Action key={i.label} wide={wide} {...i} />)}</>;
}

// The records of a grid as one tray: it opens that grid's leaderboard
export function RecordsTray({ url, mine, className = '' }: { url: string; mine?: string | number | null; className?: string }) {
  return (
    <Link href={`/leaderboard?u=${encodeURIComponent(url)}`} aria-label="Leaderboard of this grid" title="Leaderboard of this grid"
      className={cn('flex min-w-0', ring, className)}>
      <m.div whileHover={{ scale: 1.02 }} className="grow flex min-w-0 min-h-12 px-3 py-2 justify-around items-center bg-background rounded-lg">
        <Records url={url} mine={mine} className="gap-3" />
      </m.div>
    </Link>
  );
}
