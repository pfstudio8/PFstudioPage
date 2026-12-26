let activeCancel: (() => void) | null = null;

function prefersReducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Interruptible scroll in either direction; never intercepts ordinary scrolling. */
export function smoothScrollTo(targetY: number): void {
  if (typeof window === 'undefined' || !Number.isFinite(targetY)) return;
  activeCancel?.();
  const startY = window.scrollY || document.documentElement.scrollTop || 0;
  const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const destination = Math.max(0, Math.min(maxY, targetY));
  const distance = destination - startY;
  if (Math.abs(distance) < 1) return;
  if (prefersReducedMotion()) {
    window.scrollTo({ top: destination, behavior: 'instant' });
    return;
  }
  const duration = Math.min(820, Math.max(420, 340 + Math.abs(distance) * .18));
  const started = performance.now();
  let raf = 0;
  let cancelled = false;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('pointerdown', stop);
    window.removeEventListener('keydown', onKey);
    preference.removeEventListener('change', stop);
    if (activeCancel === stop) activeCancel = null;
  };
  const onKey = (event: KeyboardEvent) => {
    if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' ','Space'].includes(event.key)) stop();
  };
  activeCancel = stop;
  window.addEventListener('wheel', stop, { passive:true });
  window.addEventListener('touchstart', stop, { passive:true });
  window.addEventListener('pointerdown', stop, { passive:true });
  window.addEventListener('keydown', onKey);
  preference.addEventListener('change', stop);
  function step(now: number) {
    if (cancelled) return;
    const t = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - t, 4);
    window.scrollTo({ top: t >= 1 ? destination : Math.round(startY + distance * eased), behavior:'instant' });
    if (t < 1) raf = requestAnimationFrame(step);
    else stop();
  }
  raf = requestAnimationFrame(step);
}

export function smoothScrollToTop(): void { smoothScrollTo(0); }

export function smoothScrollToElement(element: HTMLElement): void {
  const margin = Number.parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  smoothScrollTo(window.scrollY + element.getBoundingClientRect().top - margin);
}
