import { useEffect } from 'react';
import { useAuthSession } from '../controller/auth.controller';
import { getAuthLoaderCopy } from '../model/auth.model';

const BRAND_LETTERS = [
  { char: 'P', isMonogram: true, barColor: 'bg-cmyk-cyan' },
  { char: 'F', isMonogram: true, barColor: 'bg-primary' },
  { char: 'S', isMonogram: false, barColor: 'bg-cmyk-magenta' },
  { char: 'T', isMonogram: false, barColor: 'bg-cmyk-yellow' },
  { char: 'U', isMonogram: false, barColor: 'bg-ink' },
  { char: 'D', isMonogram: false, barColor: 'bg-cmyk-cyan' },
  { char: 'I', isMonogram: false, barColor: 'bg-cmyk-magenta' },
  { char: 'O', isMonogram: false, barColor: 'bg-cmyk-yellow' },
] as const;

export default function AuthLoaderView() {
  const { transition } = useAuthSession();
  const isVisible = transition !== null;

  useEffect(() => {
    if (!isVisible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isVisible]);

  if (!transition) return null;

  const isLogout = transition.kind === 'logout';
  const isRegister = transition.kind === 'register';
  const copy = getAuthLoaderCopy(transition.kind, transition.userName);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${copy.eyebrow}, PFstudio`}
      data-loader-mode={transition.kind}
      className={`fixed inset-0 z-[100] bg-surface/96 backdrop-blur-md flex items-center justify-center p-5 sm:p-8 overflow-hidden overscroll-contain transition-opacity duration-300 ease-out ${
        transition.exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 animate-pf-loader-in'
      }`}
    >
      <div className="relative z-10 w-full max-w-[460px] flex flex-col items-center text-center gap-6 animate-pf-loader-content">
        {/* Clean Sentence-Case Status Indicator */}
        <div className="inline-flex items-center gap-2 rounded-full bg-surface-lowest border border-outline-variant px-3.5 py-1.5">
          <span
            className={`w-2 h-2 rounded-full animate-pf-dot ${
              isLogout ? 'bg-outline' : isRegister ? 'bg-cmyk-cyan' : 'bg-primary'
            }`}
            aria-hidden="true"
          />
          <span className="text-xs font-bold text-ink">{copy.eyebrow}</span>
        </div>

        {/* Kinetic P F S T U D I O Print-Proof Registration Sheet */}
        <div className="relative w-full rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden">
          <div className="h-1.5 w-full cmyk-bar" aria-hidden="true" />

          <div className="relative studio-proof-frame px-5 py-9 sm:px-8 sm:py-11 overflow-hidden">
            {/* 4 Precision Studio Crop Marks */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-3 w-3 h-3 border-t-[1.5px] border-l-[1.5px] border-outline/75"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-3 right-3 w-3 h-3 border-t-[1.5px] border-r-[1.5px] border-outline/75"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 left-3 w-3 h-3 border-b-[1.5px] border-l-[1.5px] border-outline/75"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 right-3 w-3 h-3 border-b-[1.5px] border-r-[1.5px] border-outline/75"
            />

            {/* Sublimation Heat-Press Registration Sweep */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 w-24 ${
                isLogout ? 'pf-heat-sweep-out' : 'pf-heat-sweep-in'
              }`}
            >
              <div className="h-full w-full bg-gradient-to-r from-transparent via-primary/14 to-transparent" />
              <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-cmyk-cyan via-cmyk-magenta to-cmyk-yellow" />
            </div>

            {/* 8 Registration Letters Forming PFSTUDIO */}
            <div
              translate="no"
              className="relative flex items-center justify-center gap-1 sm:gap-2 select-none"
              style={{ perspective: '600px' }}
              aria-label="PFSTUDIO"
            >
              {BRAND_LETTERS.map((item, idx) => {
                const orderIndex = isLogout ? BRAND_LETTERS.length - 1 - idx : idx;
                const letterDelayMs = 50 + orderIndex * 75;
                const plateDelayMs = 30 + orderIndex * 75;
                const showDividerAfter = idx === 1;

                return (
                  <div key={item.char} className="inline-flex items-center">
                    <span
                      data-pf-letter={item.char}
                      className="relative inline-flex items-center justify-center w-8 h-12 sm:w-10 sm:h-14"
                    >
                      {/* Cyan CMYK Offset Plate */}
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: `${plateDelayMs}ms` }}
                        className={`pointer-events-none absolute inset-0 flex items-center justify-center font-display font-extrabold text-[34px] sm:text-[42px] leading-none text-cmyk-cyan mix-blend-multiply ${
                          isLogout ? 'pf-plate-cyan-out' : 'pf-plate-cyan-in'
                        }`}
                      >
                        {item.char}
                      </span>

                      {/* Magenta CMYK Offset Plate */}
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: `${plateDelayMs + 22}ms` }}
                        className={`pointer-events-none absolute inset-0 flex items-center justify-center font-display font-extrabold text-[34px] sm:text-[42px] leading-none text-cmyk-magenta mix-blend-multiply ${
                          isLogout ? 'pf-plate-magenta-out' : 'pf-plate-magenta-in'
                        }`}
                      >
                        {item.char}
                      </span>

                      {/* Yellow Shimmer Micro-Plate (entry imprint only) */}
                      {!isLogout && (
                        <span
                          aria-hidden="true"
                          style={{ animationDelay: `${plateDelayMs + 36}ms` }}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center font-display font-extrabold text-[34px] sm:text-[42px] leading-none text-cmyk-yellow mix-blend-multiply pf-plate-yellow-in"
                        >
                          {item.char}
                        </span>
                      )}

                      {/* Master Crisp Carbon/Magenta Ink Glyph */}
                      <span
                        style={{ animationDelay: `${letterDelayMs}ms` }}
                        className={`relative z-10 font-display font-extrabold text-[34px] sm:text-[42px] leading-none tracking-tight ${
                          item.isMonogram ? 'text-primary' : 'text-ink'
                        } ${isLogout ? 'pf-letter-release' : 'pf-letter-imprint'}`}
                      >
                        {item.char}
                      </span>
                    </span>

                    {/* Registration Mark between PF and STUDIO */}
                    {showDividerAfter && (
                      <span
                        aria-hidden="true"
                        className="mx-1 sm:mx-1.5 inline-flex flex-col items-center justify-center gap-1"
                      >
                        <span className="w-px h-2.5 bg-outline-variant" />
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pf-dot" />
                        <span className="w-px h-2.5 bg-outline-variant" />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 8-Step Synced CMYK Registration Bar */}
            <div
              aria-hidden="true"
              className="mt-7 grid grid-cols-8 gap-1.5 max-w-[288px] mx-auto"
            >
              {BRAND_LETTERS.map((item, idx) => {
                const orderIndex = isLogout ? BRAND_LETTERS.length - 1 - idx : idx;
                const barDelayMs = 90 + orderIndex * 75;
                return (
                  <div
                    key={`bar-${item.char}`}
                    className="h-1.5 rounded-full bg-surface-container overflow-hidden"
                  >
                    <div
                      style={{ animationDelay: `${barDelayMs}ms` }}
                      className={`h-full w-full rounded-full ${item.barColor} ${
                        isLogout ? 'pf-segment-out' : 'pf-segment-in'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-xs font-medium text-ink-muted">{copy.footerNote}</p>
          </div>
        </div>

        {/* Personalized Message */}
        <div className="flex flex-col items-center gap-1.5 max-w-sm">
          <p className="font-display text-2xl font-extrabold tracking-[-0.02em] text-ink leading-snug text-balance">
            {copy.message}
          </p>
          <p className="text-sm text-ink-muted leading-relaxed text-pretty">{copy.submessage}</p>
        </div>
      </div>
    </div>
  );
}
