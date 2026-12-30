import {RefObject, useEffect, useState} from 'react';

export function computeRtlPeekOffset(isRtl: boolean, distance = 28): number {
  return isRtl ? -Math.abs(distance) : Math.abs(distance);
}

/**
 * Triggers a gentle, one-time horizontal scroll peek & return when a scrollable track
 * enters the viewport AND actually overflows.
 * - Uses scrollTo/scrollBy instead of CSS transform on the scrollbox so the container itself
 *   never shifts away from the screen edge.
 * - Re-checks overflow when `itemCount` changes or the container resizes (handles async loading).
 * - Dynamically listens to prefers-reduced-motion changes.
 * - Cancels immediately on user touch, pointer, or wheel interaction.
 */
export function useSwipeGuidance(
  ref: RefObject<HTMLElement | null>,
  isRtl: boolean,
  enabled = true,
  itemCount = 0,
): {guidanceClass: string; dismissGuidance: () => void} {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || dismissed || !el || typeof window === 'undefined') return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery?.matches ?? false;
    let triggered = false;
    let inView = false;
    let cancelled = false;
    let peekTimer: number | null = null;
    let returnTimer: number | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const clearTimers = () => {
      if (peekTimer !== null) {
        window.clearTimeout(peekTimer);
        peekTimer = null;
      }
      if (returnTimer !== null) {
        window.clearTimeout(returnTimer);
        returnTimer = null;
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        cancelled = true;
        clearTimers();
      }
    };
    motionQuery?.addEventListener?.('change', handleMotionChange);

    const onUserInteract = () => {
      cancelled = true;
      triggered = true;
      clearTimers();
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
    };

    el.addEventListener('touchstart', onUserInteract, {passive: true, once: true});
    el.addEventListener('pointerdown', onUserInteract, {passive: true, once: true});
    el.addEventListener('wheel', onUserInteract, {passive: true, once: true});

    const tryTrigger = () => {
      if (triggered || cancelled || reduced || !inView) return;
      const track = ref.current;
      if (!track || typeof track.scrollTo !== 'function') return;
      if (track.scrollWidth <= track.clientWidth + 8) return;
      // Only nudge when user is still at the start edge.
      if (Math.abs(track.scrollLeft) > 6) {
        triggered = true;
        return;
      }

      triggered = true;
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();

      peekTimer = window.setTimeout(() => {
        if (cancelled || reduced || !ref.current) return;
        const peekOffset = computeRtlPeekOffset(isRtl, 32);
        ref.current.scrollTo({left: peekOffset, behavior: 'smooth'});
        returnTimer = window.setTimeout(() => {
          if (cancelled || reduced || !ref.current) return;
          ref.current.scrollTo({left: 0, behavior: 'smooth'});
        }, 520);
      }, 280);
    };

    if (typeof IntersectionObserver !== 'undefined') {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
          if (inView) tryTrigger();
        },
        {threshold: 0.35},
      );
      intersectionObserver.observe(el);
    } else {
      inView = true;
      tryTrigger();
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (inView) tryTrigger();
      });
      resizeObserver.observe(el);
    }

    // Also attempt once after async itemCount updates render.
    const checkAfterPaint = window.requestAnimationFrame(tryTrigger);

    return () => {
      window.cancelAnimationFrame(checkAfterPaint);
      clearTimers();
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      motionQuery?.removeEventListener?.('change', handleMotionChange);
      el.removeEventListener('touchstart', onUserInteract);
      el.removeEventListener('pointerdown', onUserInteract);
      el.removeEventListener('wheel', onUserInteract);
    };
  }, [ref, isRtl, enabled, itemCount, dismissed]);

  const dismissGuidance = () => setDismissed(true);
  // Keep empty string so scrollable containers never receive CSS transform shifting them off-screen.
  return {guidanceClass: '', dismissGuidance};
}
