'use client'

import { useEffect, useState } from 'react';
import { subscribeScores, subscribeTries } from '@/lib/nostr';
import { sumTries, type TriesReport } from '@/lib/profile';
import type { CommunityScore } from '@/lib/scoreEvent';

// urls = the grids to load ; authors = null -> world ; [] -> no subscription
// Returns every grid's scores sorted best first, each one carries its url.
export function useCommunityScores(urls: string[], authors: string[] | null) {
  const [scores, setScores] = useState<CommunityScore[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const key = `${urls.join(',')}|${authors ? authors.join(',') : '*'}`;

  useEffect(() => {
    setScores([]);
    if (urls.length === 0 || (authors && authors.length === 0)) { setIsLoading(false); return; }
    setIsLoading(true);
    const byKey = new Map<string, CommunityScore>(); // one score per (grid, pubkey), the newest
    const removed = new Map<string, number>();       // (grille, pubkey) -> when they removed their score: older copies still served by a relay are dropped
    const publish = () => setScores([...byKey.values()].filter(s => s.timestamp > (removed.get(`${s.url}|${s.pubkey}`) ?? 0)).sort((a, b) => a.rank - b.rank));
    // relays give no reliable end signal: 1.5 s at most
    const timer = setTimeout(() => setIsLoading(false), 1500);
    const close = subscribeScores(urls, authors, s => {
      const k = `${s.url}|${s.pubkey}`;
      const prev = byKey.get(k);
      if (!prev || prev.timestamp < s.timestamp) byKey.set(k, s);
      publish();
      setIsLoading(false);
    }, (url, pubkey, at) => { const k = `${url}|${pubkey}`; removed.set(k, Math.max(at, removed.get(k) ?? 0)); publish(); });
    return () => { clearTimeout(timer); close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { scores, isLoading };
}

// Tries so far of each player on a grid (pubkey -> total of their devices), absent if they published none
export function useCommunityTries(url: string) {
  const [state, setState] = useState<{ url: string; tries: Record<string, number> }>({ url, tries: {} });

  useEffect(() => {
    const reports = new Map<string, Map<string, TriesReport>>(); // pubkey -> device -> report
    return subscribeTries(url, (pubkey, report) => {
      const devices = reports.get(pubkey) ?? new Map<string, TriesReport>();
      reports.set(pubkey, devices.set(report.device, report));
      const total = sumTries([...devices.values()]);
      setState(s => ({ url, tries: { ...(s.url === url ? s.tries : {}), [pubkey]: total } }));
    });
  }, [url]);

  return state.url === url ? state.tries : {};
}
