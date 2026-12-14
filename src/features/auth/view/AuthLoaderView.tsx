import { useEffect } from 'react';
import { useAuthSession } from '../controller/auth.controller';
import { getAuthLoaderCopy } from '../model/auth.model';

const BRAND_LETTERS = [
  { char: 'P', isMonogram: true },
  { char: 'F', isMonogram: true },
  { char: 'S', isMonogram: false },
  { char: 'T', isMonogram: false },
  { char: 'U', isMonogram: false },
  { char: 'D', isMonogram: false },
  { char: 'I', isMonogram: false },
  { char: 'O', isMonogram: false },
] as const;

export default function AuthLoaderView() {
  const { transition } = useAuthSession();
  const isVisible = transition !== null;

  useEffect(() => {
    if (!isVisible) return;
    if (typeof window !== 'undefined') {
      window.__PF_SONNER_DISMISS__?.();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isVisible]);

  if (!transition) return null;

  const isLogout = transition.kind === 'logout';
  const copy = getAuthLoaderCopy(transition.kind, transition.userName);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${copy.eyebrow}, PFstudio`}
      data-loader-mode={transition.kind}
      className={`fixed inset-0 z-[100] bg-surface/97 backdrop-blur-xl flex flex-col items-center justify-center p-6 sm:p-8 overflow-hidden overscroll-contain transition-opacity duration-300 ease-out ${
        transition.exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 animate-pf-loader-in'
      }`}
    >
      <div className="w-full max-w-md flex flex-col items-center text-center animate-pf-loader-content">
        {/* Quiet Architectural Status Indicator */}
        <div className="inline-flex items-center gap-2.5 text-xs font-medium text-ink-muted mb-7">
          <span
            className={`w-1.5 h-1.5 rounded-full animate-pf-dot ${
              isLogout ? 'bg-outline' : 'bg-primary'
            }`}
            aria-hidden="true"
          />
          <span>{copy.eyebrow}</span>
        </div>

        {/* Masked Editorial Wordmark — Zero Boxes, Zero Ghosting */}
        <div
          translate="no"
          aria-label="PFSTUDIO"
          className="inline-flex items-center justify-center select-none"
        >
          <span className="inline-flex items-center gap-[2px] mr-3.5" aria-hidden="true">
            <span className="w-[2.5px] h-7 sm:h-8 bg-cmyk-cyan" />
            <span className="w-[2.5px] h-7 sm:h-8 bg-cmyk-magenta" />
            <span className="w-[2.5px] h-7 sm:h-8 bg-cmyk-yellow" />
          </span>

          <div className="inline-flex items-baseline">
            {BRAND_LETTERS.map((item, idx) => {
              const orderIndex = isLogout ? BRAND_LETTERS.length - 1 - idx : idx;
              const letterDelayMs = 40 + orderIndex * 52;
              const addGapAfter = idx === 1;

              return (
                <span
                  key={item.char}
                  data-pf-letter={item.char}
                  className={`inline-block overflow-hidden py-1 ${addGapAfter ? 'mr-2.5 sm:mr-3' : 'mr-[2px] last:mr-0'}`}
                >
                  <span
                    style={{ animationDelay: `${letterDelayMs}ms` }}
                    className={`inline-block font-display text-[32px] sm:text-[42px] leading-none tracking-[-0.04em] ${
                      item.isMonogram ? 'font-extrabold text-ink' : 'font-semibold text-ink/85'
                    } ${isLogout ? 'pf-letter-release' : 'pf-letter-imprint'}`}
                  >
                    {item.char}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Single Calibrated Hairline Progress Rail */}
        <div
          aria-hidden="true"
          className="relative mt-7 w-56 sm:w-64 h-[2px] bg-outline-variant/75 overflow-hidden"
        >
          <div
            className={`absolute inset-y-0 left-0 w-1/2 ${
              isLogout
                ? 'bg-ink/60 pf-heat-sweep-out'
                : 'bg-gradient-to-r from-cmyk-cyan via-cmyk-magenta to-ink pf-heat-sweep-in'
            }`}
          />
        </div>

        {/* Clean Editorial Message */}
        <div className="mt-7 flex flex-col items-center gap-1.5 max-w-sm">
          <p className="font-display text-xl sm:text-2xl font-bold tracking-[-0.025em] text-ink leading-snug text-balance">
            {copy.message}
          </p>
          <p className="text-[13px] sm:text-sm text-ink-muted leading-relaxed text-pretty">
            {copy.submessage}
          </p>
        </div>
      </div>
    </div>
  );
}
