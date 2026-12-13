'use client'

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Share, SquarePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const KEY = 'switch-install-dismissed';
const DELAY = 5000; // not on arrival: the player first sees the game

// Chrome-like browsers only: the install prompt they hand over (not in the DOM typings)
interface InstallEvent extends Event { prompt(): Promise<unknown> }

type Kind = 'native' | 'ios' | 'manual';

// A discreet offer to add switch to the home screen, on mobile browsers, on the start page, once (a dismissal is kept).
// Chrome and Samsung Internet give a one-tap install; Safari (and other iOS browsers) can only be told where the menu is.
export function InstallPrompt() {
  const pathname = usePathname();
  const [kind, setKind] = useState<Kind | null>(null);
  const [event, setEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const mobile = /Android|iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua)); // iPadOS poses as a Mac
    const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    let dismissed = false;
    try { dismissed = !!localStorage.getItem(KEY); } catch {}
    if (!mobile || installed || dismissed || process.env.NODE_ENV !== 'production') return;

    const ios = /iPhone|iPad|iPod|Macintosh/.test(ua);
    let timer: ReturnType<typeof setTimeout>;
    const onPrompt = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); timer = setTimeout(() => setKind('native'), DELAY); };
    const onInstalled = () => setKind(null);
    addEventListener('beforeinstallprompt', onPrompt);
    addEventListener('appinstalled', onInstalled);
    // iOS never fires beforeinstallprompt. Other browsers that do not either (Firefox) get no offer: a wrong hint is worse than none.
    if (ios) timer = setTimeout(() => setKind('ios'), DELAY);
    return () => { clearTimeout(timer); removeEventListener('beforeinstallprompt', onPrompt); removeEventListener('appinstalled', onInstalled); };
  }, []);

  if (!kind || pathname !== '/') return null;

  const close = () => { try { localStorage.setItem(KEY, '1'); } catch {} setKind(null); };
  const install = async () => { await event?.prompt(); close(); };

  return (
    <aside
      role="complementary"
      aria-label="Install switch"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] animate-in fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
    >
      <div className="flex items-center gap-3 p-3 pl-4 bg-background text-foreground rounded-lg shadow-lg border">
        <p className="grow text-sm">
          {kind === 'ios'
            ? <>Add switch to your home screen: tap <Share aria-label="Share" className="inline size-4 align-text-bottom" /> then <SquarePlus aria-hidden className="inline size-4 align-text-bottom" /> <strong>Add to Home Screen</strong>.</>
            : 'Add switch to your home screen to play offline.'}
        </p>
        {kind === 'native' && <Button size="sm" className="h-10 shrink-0" onClick={install}>Add</Button>}
        <Button size="icon" variant="ghost" className="size-10 shrink-0" aria-label="Dismiss" onClick={close}><X aria-hidden /></Button>
      </div>
    </aside>
  );
}
