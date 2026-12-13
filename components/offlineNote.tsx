'use client'

import { WifiOff } from 'lucide-react';
import { useOnline } from '@/hooks/useOnline';

// Shown where the community needs the network. The game itself never does.
export function OfflineNote({ what = 'The community' }: { what?: string }) {
  if (useOnline()) return null;
  return (
    <p role="status" className="flex items-center gap-2 p-4 bg-background rounded-lg">
      <WifiOff aria-hidden size={20} className="shrink-0" />
      <span>You are offline. {what} comes back with the network; your own scores are safe on this device and are sent later.</span>
    </p>
  );
}
