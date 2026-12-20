let activeCancel: (() => void) | null = null;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smooth, interruptible scroll to top with a quintic ease-out deceleration.
 * Respects `prefers-reduced-motion` and cancels immediately on user wheel,
 * touch, pointer, or scroll-key input so it never fights the user.
 */
export function smoothScrollToTop(): void {
  if (typeof window === 'undefined') return;

  if (activeCancel) {
    activeCancel();
    activeCancel = null;
  }

  const startY = window.scrollY || document.documentElement.scrollTop || 0;
  if (startY <= 0) return;

  if (prefersReducedMotion()) {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    return;
  }

  // Scale duration gently with distance: brisk for short hops, unhurried from footer
  const durationMs = Math.min(760, Math.max(400, Math.round(320 + startY * 0.22)));
  const startTime = performance.now();
  let rafId: number | null = null;
  let cancelled = false;

  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('pointerdown', stop);
    window.removeEventListener('keydown', onKeyDown);
    if (activeCancel === stop) {
      activeCancel = null;
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'PageDown' ||
      event.key === 'PageUp' ||
      event.key === 'Space' ||
      event.key === ' '
    ) {
      stop();
    }
  };

  activeCancel = stop;
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('pointerdown', stop, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true });

  const step = (now: number) => {
    if (cancelled) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    // Quintic ease-out: glides cleanly into the top edge
    const eased = 1 - Math.pow(1 - progress, 5);
    const nextY = progress >= 1 ? 0 : Math.round(startY * (1 - eased));

    window.scrollTo({ top: nextY, behavior: 'instant' as ScrollBehavior });

    if (progress < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      stop();
    }
  };

  rafId = window.requestAnimationFrame(step);
}
