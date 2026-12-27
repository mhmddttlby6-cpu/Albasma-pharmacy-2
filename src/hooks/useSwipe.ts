import {useRef} from 'react';

export function useSwipe(onSwipeLeft: () => void, onSwipeRight: () => void, threshold = 42) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    startX.current = touch.clientX;
    startY.current = touch.clientY;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (startX.current === null || startY.current === null) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - startX.current;
    const dy = touch.clientY - startY.current;
    startX.current = null;
    startY.current = null;

    if (Math.abs(dx) < threshold || Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) onSwipeLeft();
    else onSwipeRight();
  };

  return {onTouchStart, onTouchEnd};
}
