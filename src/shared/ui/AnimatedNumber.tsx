import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  format: (value: number) => string;
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function AnimatedNumber({
  value,
  format,
  durationMs = 240,
  className,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const currentRef = useRef<number>(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const from = currentRef.current;
    const delta = value - from;

    if (delta === 0 || durationMs <= 0 || prefersReducedMotion()) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Ease-out cubic: brisk launch, crisp studio settle
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = progress >= 1 ? value : Math.round(from + delta * eased);

      currentRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [value, durationMs]);

  return (
    <span className={className}>
      <span aria-hidden="true">{format(displayValue)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
