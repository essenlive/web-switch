'use client'

import { useEffect } from 'react';

// Mounted on the game screen only. Keeps the game from being left by accident on mobile: no edge swipe back/forward (iOS Safari, Chrome, Firefox) and no pull-to-refresh.
// CSS overscroll-behavior covers pull-to-refresh and most edge swipes; the touchstart guard covers the iOS edge swipes CSS cannot stop.
// Browser chrome buttons and the system gesture outside the page stay out of reach of any web page.
const EDGE = 16;

export function GestureGuard() {
  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t && (t.clientX <= EDGE || t.clientX >= window.innerWidth - EDGE)) e.preventDefault();
    };
    const root = document.documentElement;
    root.classList.add('game-gestures-locked');
    document.addEventListener('touchstart', onStart, { passive: false });
    return () => {
      root.classList.remove('game-gestures-locked');
      document.removeEventListener('touchstart', onStart);
    };
  }, []);
  return null;
}
