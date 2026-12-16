import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AUTH_COPY, type AuthVisualKey } from '../model/auth.model';

interface AuthVisualPanelProps {
  visualKey: AuthVisualKey;
  onAction: () => void;
  actionHref?: string;
}

const VISUAL_KEYS: AuthVisualKey[] = ['login', 'register', 'recovery'];

export default function AuthVisualPanel({
  visualKey,
  onAction,
  actionHref,
}: AuthVisualPanelProps) {
  const activeCopy = AUTH_COPY[visualKey];
  const isGoingToRegister = activeCopy.switchIcon === 'register';

  const ctaContent = (
    <>
      {!isGoingToRegister && (
        <ArrowLeft
          className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
          aria-hidden="true"
        />
      )}
      <span className="text-[12.5px] font-semibold">{activeCopy.switchCta}</span>
      {isGoingToRegister && (
        <ArrowRight
          className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      )}
    </>
  );

  const ctaClasses =
    'group shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-full bg-ink text-on-primary px-4 py-1.5 shadow-[0_8px_20px_-10px_rgba(14,16,20,0.45)] transition-[background-color,transform] duration-200 hover:bg-primary active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer';

  return (
    <aside className="h-full w-full p-3 bg-surface-lowest">
      <div className="relative h-full w-full min-h-[460px] lg:min-h-0 rounded-[20px] overflow-hidden bg-surface-container flex flex-col justify-end p-5 xl:p-6">
        {/* Full-Bleed Sunlit Studio Photography */}
        {VISUAL_KEYS.map((key) => {
          const copy = AUTH_COPY[key];
          const isActive = visualKey === key;
          return (
            <img
              key={key}
              src={copy.image}
              width={1200}
              height={900}
              alt={copy.imageAlt}
              decoding="async"
              fetchPriority="low"
              className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.04]'
              }`}
            />
          );
        })}

        {/* Soft bottom depth vignette so the floating glass card always anchors cleanly */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink/28 via-ink/8 to-transparent"
          aria-hidden="true"
        />

        {/* Single Luminous Frosted-Glass Floating Card */}
        <div className="relative z-10 rounded-2xl bg-white/88 backdrop-blur-xl border border-white/80 p-5 shadow-[0_18px_40px_-16px_rgba(14,16,20,0.26)] flex flex-col gap-4">
          <div className="relative grid">
            {VISUAL_KEYS.map((key) => {
              const copy = AUTH_COPY[key];
              const isActive = visualKey === key;
              return (
                <div
                  key={key}
                  aria-hidden={!isActive}
                  className={`col-start-1 row-start-1 flex flex-col gap-1.5 transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive
                      ? 'opacity-100 translate-y-0 pointer-events-auto'
                      : 'opacity-0 translate-y-1.5 pointer-events-none'
                  }`}
                >
                  <h2 className="font-display text-[22px] xl:text-[24px] leading-[1.15] font-bold tracking-[-0.025em] text-ink text-balance">
                    {copy.title}
                  </h2>
                  <p className="text-[13.5px] leading-[1.55] text-ink-muted text-pretty">
                    {copy.subtitle}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-3.5 border-t border-ink/[0.08] flex items-center justify-between gap-3">
            <span className="text-[12.5px] font-medium text-ink-muted">
              {activeCopy.switchPrompt}
            </span>
            {actionHref ? (
              <a href={actionHref} className={ctaClasses}>
                {ctaContent}
              </a>
            ) : (
              <button type="button" onClick={onAction} className={ctaClasses}>
                {ctaContent}
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
