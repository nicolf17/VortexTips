import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { refreshAll } from '../utils/useData';

const TRIGGER_PX = 64;
const MAX_PX = 90;

/** Something between the finger and the page is scrolled down, so the gesture is a normal scroll. */
function isScrolled(target: EventTarget | null): boolean {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
    if (getComputedStyle(el).position === 'fixed') return false; // a page over the list has its own scroll
  }
  return window.scrollY > 0;
}

/** Pulling down from the top reloads whatever is on screen. */
export const PullToRefresh: React.FC = () => {
  const [pulled, setPulled] = useState<number>(0);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const busy = useRef(false);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let isPulling = false;
    let distance = 0;
    const reset = () => {
      start = null;
      isPulling = false;
      distance = 0;
      setPulled(0);
    };
    const onStart = (e: TouchEvent) => {
      reset();
      if (busy.current || e.touches.length !== 1 || isScrolled(e.target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) return reset();
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!isPulling) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // Up or sideways: a scroll or one of the rows that slide
        if (dy <= Math.abs(dx)) return void (start = null);
        isPulling = true;
      }
      if (e.cancelable) e.preventDefault(); // the browser's own bounce or full reload
      distance = Math.max(0, Math.min(MAX_PX, dy / 2));
      setPulled(distance);
    };
    const onEnd = async () => {
      const shouldRefresh = isPulling && distance >= TRIGGER_PX;
      reset();
      if (!shouldRefresh) return;
      busy.current = true;
      setIsRefreshing(true);
      // Some data takes a minute: it keeps loading on its own without holding the indicator
      await Promise.race([refreshAll(), new Promise((resolve) => setTimeout(resolve, 8000))]);
      busy.current = false;
      setIsRefreshing(false);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', reset);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', reset);
    };
  }, []);

  if (!isRefreshing && pulled === 0) return null;
  const offset = isRefreshing ? TRIGGER_PX : pulled;
  return (
    <div
      role="status"
      aria-label={isRefreshing ? 'Actualizando' : undefined}
      className="fixed left-1/2 top-0 z-[80] w-10 h-10 rounded-full bg-[#17365f] border border-sky-500/50 shadow-lg flex items-center justify-center pointer-events-none"
      style={{ transform: `translate(-50%, ${offset - 40}px)`, opacity: Math.min(1, offset / TRIGGER_PX) }}
    >
      <RefreshCw
        className={`w-5 h-5 text-sky-200 ${isRefreshing ? 'animate-spin' : ''}`}
        style={isRefreshing ? undefined : { transform: `rotate(${pulled * 4}deg)` }}
      />
    </div>
  );
};
