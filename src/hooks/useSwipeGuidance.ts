import {RefObject, useEffect, useState} from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Triggers a subtle one-time sideways nudge & settle wiggle class when a
 * horizontally scrollable container first enters the viewport and actually overflows.
 * Automatically respects prefers-reduced-motion and stops immediately on user interaction.
 */
export function useSwipeGuidance(
  ref: RefObject<HTMLElement | null>,
  isRtl: boolean,
  enabled = true,
): {guidanceClass: string; dismissGuidance: () => void} {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || prefersReducedMotion()) return;

    let triggered = false;
    let endTimer: number | null = null;
    let observer: IntersectionObserver | null = null;

    const stop = () => {
      if (endTimer !== null) {
        window.clearTimeout(endTimer);
        endTimer = null;
      }
      setActive(false);
    };

    const onUserInteract = () => {
      triggered = true;
      stop();
      observer?.disconnect();
    };

    el.addEventListener('touchstart', onUserInteract, {passive: true, once: true});
    el.addEventListener('pointerdown', onUserInteract, {passive: true, once: true});
    el.addEventListener('wheel', onUserInteract, {passive: true, once: true});

    const triggerIfOverflowing = () => {
      if (triggered) return;
      const current = ref.current;
      if (!current || prefersReducedMotion()) return;
      if (current.scrollWidth <= current.clientWidth + 8) return;

      triggered = true;
      setActive(true);
      observer?.disconnect();
      endTimer = window.setTimeout(() => {
        setActive(false);
        endTimer = null;
      }, 1250);
    };

    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            triggerIfOverflowing();
          }
        },
        {threshold: 0.35},
      );
      observer.observe(el);
    } else {
      triggerIfOverflowing();
    }

    return () => {
      observer?.disconnect();
      if (endTimer !== null) window.clearTimeout(endTimer);
      el.removeEventListener('touchstart', onUserInteract);
      el.removeEventListener('pointerdown', onUserInteract);
      el.removeEventListener('wheel', onUserInteract);
    };
  }, [ref, enabled]);

  const dismissGuidance = () => setActive(false);
  const guidanceClass = active ? (isRtl ? 'swipe-guidance-rtl' : 'swipe-guidance-ltr') : '';
  return {guidanceClass, dismissGuidance};
}
