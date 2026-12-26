/**
 * Animates a floating thumbnail from a source image to the cart trigger
 * (element marked with `data-cart-target`). No-op when the user prefers
 * reduced motion or the target is not visible.
 */
export function flyToCart(source: HTMLElement | null): void {
  if (typeof window === 'undefined' || !source) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (typeof source.animate !== 'function') return;
  const target = Array.from(document.querySelectorAll<HTMLElement>('[data-cart-target]')).find(el => {
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight && rect.right > 0 && rect.left < window.innerWidth;
  });
  if (!target) return;

  const from = source.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  if (to.width === 0 || from.width === 0 || from.height === 0 || from.bottom <= 0 || from.top >= window.innerHeight) return;

  const size = Math.min(from.width, from.height, 120);
  const startX = from.left + from.width / 2 - size / 2;
  const startY = from.top + from.height / 2 - size / 2;
  const dx = to.left + to.width / 2 - (startX + size / 2);
  const dy = to.top + to.height / 2 - (startY + size / 2);

  const ghost = document.createElement('div');
  const src =
    source instanceof HTMLImageElement ? source.currentSrc || source.src : '';
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${startX}px`,
    top: `${startY}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '14px',
    backgroundImage: src ? `url("${src}")` : 'none',
    backgroundColor: 'var(--color-primary)',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    boxShadow: '0 12px 28px -8px rgba(14,16,20,0.35)',
    pointerEvents: 'none',
    zIndex: '9999',
    willChange: 'transform, opacity',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(ghost);

  // Arc: rise a bit at the middle of the trip.
  const lift = Math.min(120, Math.abs(dy) * 0.35 + 40);
  const anim = ghost.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1, borderRadius: '14px' },
      {
        transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(0.62) rotate(10deg)`,
        opacity: 0.92,
        offset: 0.5,
      },
      {
        transform: `translate(${dx}px, ${dy}px) scale(0.16) rotate(22deg)`,
        opacity: 0,
        borderRadius: '50%',
      },
    ],
    { duration: 650, easing: 'cubic-bezier(0.22, 0.75, 0.3, 1)', fill: 'forwards' },
  );

  const cleanup = () => {
    ghost.remove();
    if (!target.isConnected) return;
    target.animate(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.16)' },
        { transform: 'scale(1)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    );
  };
  anim.onfinish = cleanup;
  anim.oncancel = () => ghost.remove();
}
