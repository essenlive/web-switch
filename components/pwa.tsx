'use client'

import { useEffect } from 'react';
import { ToastAction } from '@/components/ui/toast';
import { useToast } from '@/hooks/useToast';
import { InstallPrompt } from '@/components/installPrompt';
import { publishPendingScores, publishPendingTries, syncMyScores } from '@/lib/nostr';

// Registers the offline worker, offers the install (production only: a cached dev server is a trap) and sends scores played offline once the network is back
export function Pwa() {
  const { toast } = useToast();

  useEffect(() => {
    const push = () => { publishPendingTries(); syncMyScores().then(() => publishPendingScores()); };
    // an installed app stays open for days: coming back to it is when another device may have played
    const onVisible = () => { if (document.visibilityState === 'visible' && navigator.onLine) push(); };
    if (navigator.onLine) push();
    addEventListener('online', push);
    document.addEventListener('visibilitychange', onVisible);

    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      const v = encodeURIComponent(process.env.NEXT_PUBLIC_UPDATED_AT ?? '');
      let reloading = false;
      const reload = () => { if (!reloading) { reloading = true; location.reload(); } };
      // a new worker waiting means a new version: the player picks the moment, never in the middle of a game
      const offer = (w: ServiceWorker) => toast({
        title: 'A new version is ready',
        duration: 60000,
        action: <ToastAction altText="Reload to update" onClick={() => w.postMessage('skip-waiting')}>Reload</ToastAction>,
      });
      navigator.serviceWorker.register(`/sw.js?v=${v}`, { scope: '/', updateViaCache: 'none' }).then(reg => {
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
        });
      }).catch(() => {});
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) reload(); });
    }
    return () => {
      removeEventListener('online', push);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [toast]);

  return <InstallPrompt />;
}
