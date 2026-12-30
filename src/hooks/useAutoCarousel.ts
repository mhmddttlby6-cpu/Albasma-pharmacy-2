import {RefObject, useEffect, useRef} from 'react';

interface UseAutoCarouselOptions {
  isRtl: boolean;
  intervalMs?: number;
  enabled?: boolean;
  resumeDelayMs?: number;
}

/**
 * Gently auto-advances a horizontally scrollable track on a fixed interval (default 2000ms).
 * - Only runs when the track is visible in the viewport, the tab is active, and content overflows.
 * - Immediately pauses during hover, touch, pointer drag, wheel scroll, or keyboard focus.
 * - Respects prefers-reduced-motion dynamically.
 * - Uses smooth native scrolling with RTL-safe offset calculation.
 */
export function useAutoCarousel(
  ref: RefObject<HTMLElement | null>,
  {isRtl, intervalMs = 2000, enabled = true, resumeDelayMs = 2600}: UseAutoCarouselOptions,
) {
  const pausedRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const inViewRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof window === 'undefined') return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery?.matches ?? false;

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
    };
    motionQuery?.addEventListener?.('change', handleMotionChange);

    const clearResumeTimer = () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };

    const pauseNow = () => {
      clearResumeTimer();
      pausedRef.current = true;
    };

    const scheduleResume = () => {
      clearResumeTimer();
      resumeTimerRef.current = window.setTimeout(() => {
        pausedRef.current = false;
        resumeTimerRef.current = null;
      }, resumeDelayMs);
    };

    const onMouseEnter = () => pauseNow();
    const onMouseLeave = () => scheduleResume();
    const onTouchStart = () => pauseNow();
    const onTouchEnd = () => scheduleResume();
    const onPointerDown = () => pauseNow();
    const onPointerUp = () => scheduleResume();
    const onWheel = () => {
      pauseNow();
      scheduleResume();
    };
    const onFocusIn = () => pauseNow();
    const onFocusOut = () => scheduleResume();

    el.addEventListener('mouseenter', onMouseEnter);
    el.addEventListener('mouseleave', onMouseLeave);
    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', onTouchEnd, {passive: true});
    el.addEventListener('pointerdown', onPointerDown, {passive: true});
    el.addEventListener('pointerup', onPointerUp, {passive: true});
    el.addEventListener('wheel', onWheel, {passive: true});
    el.addEventListener('focusin', onFocusIn);
    el.addEventListener('focusout', onFocusOut);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inViewRef.current = entries.some((entry) => entry.isIntersecting);
        },
        {threshold: 0.25},
      );
      observer.observe(el);
    } else {
      inViewRef.current = true;
    }

    const advanceOneStep = () => {
      const track = ref.current;
      if (!track || reduced || pausedRef.current || !inViewRef.current || document.hidden) {
        return;
      }
      const maxScroll = track.scrollWidth - track.clientWidth;
      if (maxScroll <= 8) return;

      const firstItem = track.firstElementChild as HTMLElement | null;
      const computed = window.getComputedStyle(track);
      const gap = parseFloat(computed.columnGap || computed.gap || '10') || 10;
      const step = firstItem
        ? Math.max(110, firstItem.getBoundingClientRect().width + gap)
        : Math.max(160, track.clientWidth * 0.6);

      const currentAbs = Math.abs(track.scrollLeft);
      const atEnd = currentAbs >= maxScroll - 8;

      if (atEnd) {
        track.scrollTo({left: 0, behavior: 'smooth'});
      } else {
        const nextAbs = Math.min(maxScroll, currentAbs + step);
        track.scrollTo({
          left: isRtl ? -nextAbs : nextAbs,
          behavior: 'smooth',
        });
      }
    };

    const timer = window.setInterval(advanceOneStep, intervalMs);

    return () => {
      window.clearInterval(timer);
      clearResumeTimer();
      observer?.disconnect();
      motionQuery?.removeEventListener?.('change', handleMotionChange);
      el.removeEventListener('mouseenter', onMouseEnter);
      el.removeEventListener('mouseleave', onMouseLeave);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('focusin', onFocusIn);
      el.removeEventListener('focusout', onFocusOut);
    };
  }, [ref, isRtl, intervalMs, enabled, resumeDelayMs]);
}
