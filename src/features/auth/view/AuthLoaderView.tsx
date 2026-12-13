import { useEffect } from 'react';
import { useAuthSession } from '../controller/auth.controller';
import { getAuthLoaderCopy } from '../model/auth.model';

const BRAND_LETTERS = [
  { char: 'P', isMonogram: true, barColor: 'bg-[#00AEEF]' },
  { char: 'F', isMonogram: true, barColor: 'bg-[#8D004A]' },
  { char: 'S', isMonogram: false, barColor: 'bg-[#B80063]' },
  { char: 'T', isMonogram: false, barColor: 'bg-[#EC008C]' },
  { char: 'U', isMonogram: false, barColor: 'bg-[#FF6B9D]' },
  { char: 'D', isMonogram: false, barColor: 'bg-[#FFD400]' },
  { char: 'I', isMonogram: false, barColor: 'bg-[#005217]' },
  { char: 'O', isMonogram: false, barColor: 'bg-[#26181C]' },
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
  const copy = getAuthLoaderCopy(transition.kind, transition.userName);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${copy.eyebrow} — PFSTUDIO`}
      data-loader-mode={transition.kind}
      className={`fixed inset-0 z-[100] bg-auth-surface-low/95 backdrop-blur-lg flex items-center justify-center p-5 sm:p-8 overflow-hidden font-auth-body transition-opacity duration-300 ease-out ${
        transition.exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 animate-pf-loader-in'
      }`}
    >
      {/* Subtle CMYK ambient studio aurora */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#00AEEF]/10 blur-3xl animate-pf-aurora" />
        <div
          className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-[#B80063]/12 blur-3xl animate-pf-aurora"
          style={{ animationDelay: '-1.8s' }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[28rem] h-48 rounded-full bg-[#FFD400]/10 blur-3xl animate-pf-aurora"
          style={{ animationDelay: '-3s' }}
        />
      </div>

      <div className="relative z-10 w-full max-w-lg flex flex-col items-center text-center gap-7 animate-pf-loader-content">
        {/* Status Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 rounded-full bg-white/90 border border-auth-outline-variant/80 px-4 py-1.5 shadow-sm">
          <span
            className={`w-2 h-2 rounded-full animate-pf-dot ${
              isLogout ? 'bg-auth-outline' : 'bg-auth-primary'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono-tech text-[11px] font-medium uppercase tracking-[0.22em] text-auth-primary">
            {copy.eyebrow}
          </span>
        </div>

        {/* Kinetic P F S T U D I O Print-Registration Stage */}
        <div className="relative w-full max-w-[440px] rounded-2xl bg-white/90 border border-auth-outline-variant/75 shadow-xl shadow-auth-ink/5 px-5 py-8 sm:px-8 sm:py-10 overflow-hidden">
          {/* 4 Precision Printer Crop Marks */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 left-3 w-3.5 h-3.5 border-t-2 border-l-2 border-auth-primary/45 rounded-tl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-3.5 h-3.5 border-t-2 border-r-2 border-auth-primary/45 rounded-tr-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 w-3.5 h-3.5 border-b-2 border-l-2 border-auth-primary/45 rounded-bl-[2px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 w-3.5 h-3.5 border-b-2 border-r-2 border-auth-primary/45 rounded-br-[2px]"
          />

          {/* Sublimation Heat-Press Laser Sweep */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 w-24 ${
              isLogout ? 'pf-heat-sweep-out' : 'pf-heat-sweep-in'
            }`}
          >
            <div className="h-full w-full bg-gradient-to-r from-transparent via-[#EC008C]/20 to-transparent" />
            <div className="absolute inset-y-2 left-1/2 -translate-x-1/2 w-[2px] bg-gradient-to-b from-[#00AEEF] via-[#B80063] to-[#FFD400] shadow-[0_0_16px_rgba(184,0,99,0.55)]" />
          </div>

          {/* 8 Sculptural Letters Forming the Loader */}
          <div
            className="relative flex items-center justify-center gap-1.5 sm:gap-2.5 select-none"
            style={{ perspective: '600px' }}
            aria-label="PFSTUDIO"
          >
            {BRAND_LETTERS.map((item, idx) => {
              const orderIndex = isLogout ? BRAND_LETTERS.length - 1 - idx : idx;
              const letterDelayMs = 60 + orderIndex * 85;
              const plateDelayMs = 40 + orderIndex * 85;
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
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center font-auth-headline text-[34px] sm:text-[44px] leading-none text-[#00AEEF] mix-blend-multiply ${
                        isLogout ? 'pf-plate-cyan-out' : 'pf-plate-cyan-in'
                      }`}
                    >
                      {item.char}
                    </span>

                    {/* Magenta CMYK Offset Plate */}
                    <span
                      aria-hidden="true"
                      style={{ animationDelay: `${plateDelayMs + 25}ms` }}
                      className={`pointer-events-none absolute inset-0 flex items-center justify-center font-auth-headline text-[34px] sm:text-[44px] leading-none text-[#EC008C] mix-blend-multiply ${
                        isLogout ? 'pf-plate-magenta-out' : 'pf-plate-magenta-in'
                      }`}
                    >
                      {item.char}
                    </span>

                    {/* Yellow Shimmer Micro-Plate (entry imprint only) */}
                    {!isLogout && (
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: `${plateDelayMs + 40}ms` }}
                        className="pointer-events-none absolute inset-0 flex items-center justify-center font-auth-headline text-[34px] sm:text-[44px] leading-none text-[#FFD400] mix-blend-multiply pf-plate-yellow-in"
                      >
                        {item.char}
                      </span>
                    )}

                    {/* Master Crisp Ink Glyph */}
                    <span
                      style={{ animationDelay: `${letterDelayMs}ms` }}
                      className={`relative z-10 font-auth-headline text-[34px] sm:text-[44px] leading-none tracking-tight ${
                        item.isMonogram ? 'text-auth-primary' : 'text-auth-ink'
                      } ${isLogout ? 'pf-letter-release' : 'pf-letter-imprint'}`}
                    >
                      {item.char}
                    </span>
                  </span>

                  {/* Subtle Studio Registration Divider between PF and STUDIO */}
                  {showDividerAfter && (
                    <span
                      aria-hidden="true"
                      className="mx-1 sm:mx-1.5 inline-flex flex-col items-center justify-center gap-1"
                    >
                      <span className="w-px h-3 bg-auth-outline-variant" />
                      <span className="w-1.5 h-1.5 rounded-full bg-auth-primary animate-pf-dot" />
                      <span className="w-px h-3 bg-auth-outline-variant" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* 8-Letter Synced CMYK Registration Progress Bar */}
          <div
            aria-hidden="true"
            className="mt-6 grid grid-cols-8 gap-1.5 max-w-[300px] mx-auto"
          >
            {BRAND_LETTERS.map((item, idx) => {
              const orderIndex = isLogout ? BRAND_LETTERS.length - 1 - idx : idx;
              const barDelayMs = 110 + orderIndex * 85;
              return (
                <div
                  key={`bar-${item.char}`}
                  className="h-1.5 rounded-full bg-auth-surface-container overflow-hidden"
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

          {/* Warm Studio Note */}
          <p className="mt-4 text-xs font-medium text-auth-ink-muted">
            {copy.footerNote}
          </p>
        </div>

        {/* Personalized Message */}
        <div className="flex flex-col items-center gap-1.5 max-w-sm">
          <p className="font-auth-headline text-2xl text-auth-ink leading-snug text-balance">
            {copy.message}
          </p>
          <p className="text-sm text-auth-ink-muted leading-relaxed text-pretty">
            {copy.submessage}
          </p>
        </div>
      </div>
    </div>
  );
}
