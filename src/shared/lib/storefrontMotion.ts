const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One-card increments, native touch scroll, mouse-only drag with a click threshold. */
export function scrollRail(rail: HTMLElement, direction: number) {
  const first = rail.children[0];
  const second = rail.children[1];
  if (!first) return;
  const step = second ? Math.abs(second.getBoundingClientRect().left - first.getBoundingClientRect().left) : first.getBoundingClientRect().width;
  if (step > 0) rail.scrollBy({ left: step * direction, behavior: reducedMotion() ? 'instant' : 'smooth' });
}

export function initDragRail(rail: HTMLElement): () => void {
  let pointer: number | null = null;
  let startX = 0;
  let origin = 0;
  let dragging = false;
  let suppressUntil = 0;
  function down(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || rail.scrollWidth <= rail.clientWidth + 2) return;
    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest('button,input,select,textarea,label');
    if (control && !control.hasAttribute('data-pf-drag-surface')) return;
    pointer = event.pointerId;
    startX = event.clientX;
    origin = rail.scrollLeft;
    dragging = false;
    suppressUntil = 0;
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    if (!dragging && Math.abs(event.clientX - startX) < 7) return;
    if (!dragging) {
      dragging = true;
      rail.dataset.dragging = 'true';
      try { rail.setPointerCapture(event.pointerId); } catch { /* window listeners still track */ }
    }
    event.preventDefault();
    rail.scrollLeft = origin - (event.clientX - startX);
  }
  function end(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    if (dragging) suppressUntil = performance.now() + 400;
    pointer = null;
    dragging = false;
    delete rail.dataset.dragging;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  }
  function click(event: MouseEvent) {
    if (event.detail !== 0 && performance.now() < suppressUntil) {
      event.preventDefault();
      event.stopPropagation();
      suppressUntil = 0;
    }
  }
  function preventImageDrag(event: DragEvent) { event.preventDefault(); }
  function key(event: KeyboardEvent) {
    if (event.target !== rail || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    scrollRail(rail, event.key === 'ArrowRight' ? 1 : -1);
  }
  rail.addEventListener('pointerdown', down);
  // Global pointer listeners are needed only during an actual drag gesture.
  rail.addEventListener('lostpointercapture', end);
  rail.addEventListener('click', click, true);
  rail.addEventListener('dragstart', preventImageDrag);
  rail.addEventListener('keydown', key);
  return () => {
    rail.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    rail.removeEventListener('lostpointercapture', end);
    rail.removeEventListener('click', click, true);
    rail.removeEventListener('dragstart', preventImageDrag);
    rail.removeEventListener('keydown', key);
    delete rail.dataset.dragging;
  };
}

/** Progressive enhancement: never hide content if script or observer is unavailable. */
export function initStorefrontMotion() {
  if (reducedMotion()) return;
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Set<Animation>();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (preference.matches || typeof entry.target.animate !== 'function') continue;
        if (entry.target.getBoundingClientRect().bottom < 0) continue;
        const animation = entry.target.animate([
          { opacity: .35, translate: '0 22px' },
          { opacity: 1, translate: '0 0' },
        ], { duration: 500, easing: 'cubic-bezier(.2,.75,.25,1)' });
        running.add(animation);
        animation.finished.then(() => running.delete(animation), () => running.delete(animation));
      }
    }, { threshold: .12 });
    document.querySelectorAll('[data-pf-reveal], #empresas > div, #preguntas > div').forEach(el => observer.observe(el));
    preference.addEventListener('change', () => {
      if (preference.matches) {
        observer.disconnect();
        running.forEach(a => a.cancel());
      }
    });
  }

  const hero = document.querySelector<HTMLElement>('.studio-hero');
  const scene = hero?.querySelector<HTMLElement>('.hero-scene');
  if (!hero || !scene) return;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  let x = 0, y = 0, frame = 0;
  function update() {
    frame = 0;
    if (preference.matches || !fine.matches) {
      scene!.style.removeProperty('--pf-scene-x');
      scene!.style.removeProperty('--pf-scene-y');
      return;
    }
    const rect = hero!.getBoundingClientRect();
    const scroll = Math.min(14, Math.max(0, -rect.top * .055));
    scene!.style.setProperty('--pf-scene-x', x.toFixed(2) + 'px');
    scene!.style.setProperty('--pf-scene-y', (y + scroll).toFixed(2) + 'px');
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !fine.matches || preference.matches) return;
    const rect = hero.getBoundingClientRect();
    x = ((event.clientX - rect.left) / Math.max(rect.width, 1) - .5) * 18;
    y = ((event.clientY - rect.top) / Math.max(rect.height, 1) - .5) * 12;
    schedule();
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { x = y = 0; schedule(); });
  let visible = true;
  if ('IntersectionObserver' in window) {
    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) schedule(); });
    visibility.observe(hero);
  }
  window.addEventListener('scroll', () => { if (visible && fine.matches && !preference.matches) schedule(); }, { passive: true });
  preference.addEventListener('change', schedule);
  fine.addEventListener('change', schedule);
}
