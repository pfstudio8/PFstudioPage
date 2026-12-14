import { LogIn, UserPlus } from 'lucide-react';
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

  const ctaContent = (
    <>
      {activeCopy.switchIcon === 'register' ? (
        <UserPlus className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
      ) : (
        <LogIn className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
      )}
      <span className="text-[13px] font-semibold">{activeCopy.switchCta}</span>
    </>
  );

  const ctaClasses =
    'shrink-0 inline-flex items-center justify-center gap-2 rounded-sm bg-surface-lowest border border-outline-variant px-4 py-2 text-ink transition-colors duration-150 hover:border-ink active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer';

  return (
    <aside className="relative overflow-hidden h-full w-full min-h-[420px] lg:min-h-0 p-7 md:p-9 lg:p-10 flex flex-col justify-between gap-7 bg-surface-low border-l border-outline-variant">
      {/* Studio Photograph Frame */}
      <div className="relative z-10 flex flex-col gap-5 shrink-0">
        <div className="flex items-center justify-between gap-3 text-xs font-medium text-ink-muted">
          <span>{activeCopy.badgeLabel}</span>
          <span className="w-8 h-[2px] cmyk-bar shrink-0" aria-hidden="true" />
        </div>

        <figure className="overflow-hidden rounded-sm border border-outline-variant bg-surface-lowest shrink-0">
          <div className="relative w-full aspect-[4/3] overflow-hidden bg-surface-container">
            {VISUAL_KEYS.map((key) => {
              const copy = AUTH_COPY[key];
              const isActive = visualKey === key;
              return (
                <img
                  key={key}
                  src={copy.image}
                  width={1200}
                  height={896}
                  alt={copy.imageAlt}
                  decoding="async"
                  fetchPriority="low"
                  className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-400 ease-out ${
                    isActive ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              );
            })}
          </div>
          <div className="h-[2px] w-full cmyk-bar" aria-hidden="true" />
        </figure>
      </div>

      {/* Editorial Copy & Bottom Mode Switch */}
      <div className="relative z-10 flex-1 flex flex-col justify-between gap-6">
        <div className="relative grid">
          {VISUAL_KEYS.map((key) => {
            const copy = AUTH_COPY[key];
            const isActive = visualKey === key;
            return (
              <div
                key={key}
                aria-hidden={!isActive}
                className={`col-start-1 row-start-1 flex flex-col gap-2 transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isActive
                    ? 'opacity-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 translate-y-1.5 pointer-events-none'
                }`}
              >
                <h2 className="font-display text-2xl xl:text-[26px] leading-[1.15] font-bold tracking-[-0.025em] text-ink text-balance">
                  {copy.title}
                </h2>
                <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[42ch]">
                  {copy.subtitle}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-5 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-[13px] font-medium text-ink-muted">{activeCopy.switchPrompt}</span>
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
    </aside>
  );
}
