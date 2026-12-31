/** Keep the store behind the drawer out of the tab order. Notifications stay actionable. */
export function activateDrawer(closeButton: HTMLButtonElement | null, trigger: HTMLElement | null) {
  const background = document.querySelectorAll<HTMLElement>(
    '[data-site-header], #contenido-principal, body > footer, [data-floating-control], a[href="#contenido-principal"]',
  );
  const previousOverflow = document.body.style.overflow;
  const suspended = Array.from(background).filter((element) => !element.inert);
  document.body.style.overflow = 'hidden';
  closeButton?.focus({ preventScroll: true });
  suspended.forEach((element) => { element.inert = true; });

  return () => {
    suspended.forEach((element) => { element.inert = false; });
    document.body.style.overflow = previousOverflow;
    trigger?.focus({ preventScroll: true });
  };
}
