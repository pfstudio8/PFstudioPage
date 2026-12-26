import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { smoothScrollToTop } from '@shared/lib/scrollToTop';

interface ScrollToTopButtonProps {
  /** Stack neatly above FloatingWhatsApp when both share the bottom-right corner. */
  aboveWhatsApp?: boolean;
  /** Scroll offset (px) before revealing the button. */
  thresholdPx?: number;
}

export default function ScrollToTopButton({
  aboveWhatsApp = false,
  thresholdPx = 320,
}: ScrollToTopButtonProps) {
  const [visible, setVisible] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const syncVisibility = () => {
      const nextVisible = window.scrollY > thresholdPx;
      setVisible((prev) => (prev === nextVisible ? prev : nextVisible));
    };

    syncVisibility();
    window.addEventListener('scroll', syncVisibility, { passive: true });
    return () => window.removeEventListener('scroll', syncVisibility);
  }, [thresholdPx]);

  useEffect(() => {
    if (!visible && buttonRef.current && document.activeElement === buttonRef.current) {
      buttonRef.current.blur();
    }
  }, [visible]);

  const positionClass = aboveWhatsApp
    ? 'bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4rem)] sm:bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+4.5rem)] right-[calc(max(1.25rem,env(safe-area-inset-right))+2px)] sm:right-[calc(max(1.25rem,env(safe-area-inset-right))+6px)]'
    : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-[max(1.25rem,env(safe-area-inset-right))]';

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={smoothScrollToTop}
      data-floating-control
      aria-label="Volver al inicio"
      title="Volver al inicio"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`group fixed ${positionClass} z-30 inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-lowest/95 backdrop-blur-md text-ink border border-outline-variant shadow-[0_10px_24px_-10px_rgba(16,25,48,0.22)] hover:border-ink hover:text-primary active:scale-[0.96] cursor-pointer transition-[opacity,transform,border-color,color,background-color] duration-200 ease-[var(--ease-out)] motion-reduce:transition-opacity motion-reduce:duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        visible
          ? 'opacity-100 translate-y-0'
          : 'opacity-0 translate-y-2 pointer-events-none motion-reduce:translate-y-0'
      }`}
    >
      <ArrowUp
        className="w-4 h-4 transition-transform duration-150 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
        aria-hidden="true"
      />
    </button>
  );
}
