'use client'

import { useSyncExternalStore } from 'react'

const subscribe = (cb: () => void) => {
  addEventListener('online', cb); addEventListener('offline', cb);
  return () => { removeEventListener('online', cb); removeEventListener('offline', cb); };
};

// navigator.onLine is only a hint (true on a network without internet): it is enough to explain an empty community list
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
