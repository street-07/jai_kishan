import { useRef } from 'react';

// Detects right-swipe gestures (outside horizontally-scrollable tables) to navigate back in browser history
export function useSwipeBack() {
  const startRef = useRef(null);

  const onTouchStart = (e) => {
    if (e.touches?.length !== 1) return;
    if (e.target?.closest?.('.overflow-x-auto')) {
      startRef.current = null;
      return;
    }
    startRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const onTouchEnd = (e) => {
    if (!startRef.current || !e.changedTouches?.length) return;
    const dx = e.changedTouches[0].clientX - startRef.current.x;
    const dy = e.changedTouches[0].clientY - startRef.current.y;
    startRef.current = null;
    if (dx > 90 && Math.abs(dy) < 55 && window.history.length > 1) {
      window.history.back();
    }
  };

  return { onTouchStart, onTouchEnd };
}
