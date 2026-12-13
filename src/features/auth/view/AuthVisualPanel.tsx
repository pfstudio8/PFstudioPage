import { Award, BadgeCheck, LockKeyhole, LogIn, UserPlus } from 'lucide-react';
import { AUTH_COPY, type AuthVisualKey } from '../model/auth.model';

interface AuthVisualPanelProps {
  visualKey: AuthVisualKey;
  onAction: () => void;
  actionHref?: string;
}

const VISUAL_KEYS: AuthVisualKey[] = ['login', 'register', 'recovery'];

function renderBadgeIcon(icon: 'verified' | 'award' | 'lock') {
  if (icon === 'award') {
    return <Award className="w-[15px] h-[15px] text-primary shrink-0" aria-hidden="true" />;
  }
  if (icon === 'lock') {
    return <LockKeyhole className="w-[15px] h-[15px] text-primary shrink-0" aria-hidden="true" />;
  }
  return <BadgeCheck className="w-[15px] h-[15px] text-primary shrink-0" aria-hidden="true" />;
}

export default function AuthVisualPanel({
  visualKey,
  onAction,
  actionHref,
}: AuthVisualPanelProps) {
  const activeCopy = AUTH_COPY[visualKey];

  const ctaContent = (
    <>
      {activeCopy.switchIcon === 'register' ? (
        <UserPlus className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
      ) : (
        <LogIn className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
      )}
      <span className="text-sm font-bold">{activeCopy.switchCta}</span>
    </>
  );

  const ctaClasses =
    'shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-surface-lowest border border-outline-variant px-5 py-2.5 text-ink transition-colors duration-150 hover:bg-surface-low hover:border-outline active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer';

  return (
    <aside className="relative overflow-hidden h-full w-full min-h-[420px] lg:min-h-0 p-6 md:p-8 lg:p-10 flex flex-col justify-start gap-6 bg-surface border-l border-outline-variant/80">
      {/* Top CMYK Registration Bar */}
      <div className="absolute top-0 inset-x-0 h-1.5 cmyk-bar" aria-hidden="true" />

      {/* Studio Print-Proof Specimen Frame (fixed 4:3 ratio — never stretches when sibling form grows) */}
      <div className="relative z-10 flex flex-col gap-5 shrink-0">
        <div className="inline-flex items-center gap-1.5 self-start rounded-md bg-surface-lowest border border-outline-variant px-3 py-1.5 text-ink">
          {renderBadgeIcon(activeCopy.badgeIcon)}
          <span className="text-xs font-bold">{activeCopy.badgeLabel}</span>
        </div>

        <figure className="relative studio-proof-frame rounded-xl border border-outline-variant bg-surface-lowest p-3 shrink-0">
          <span
            className="pointer-events-none select-none absolute top-1 left-2 text-[11px] leading-none text-outline/80"
            aria-hidden="true"
          >
            +
          </span>
          <span
            className="pointer-events-none select-none absolute top-1 right-2 text-[11px] leading-none text-outline/80"
            aria-hidden="true"
          >
            +
          </span>

          <div className="relative w-full aspect-[4/3] overflow-hidden rounded-lg border border-outline-variant/80 bg-surface-low">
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
          <div className="h-1 w-full cmyk-bar mt-2.5 rounded-full" aria-hidden="true" />
        </figure>
      </div>

      {/* Copy & Bottom Mode Switch */}
      <div className="relative z-10 flex-1 flex flex-col gap-5">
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
                <h2 className="font-display text-2xl xl:text-[28px] leading-tight font-extrabold tracking-[-0.025em] text-ink text-balance">
                  {copy.title}
                </h2>
                <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[44ch]">
                  {copy.subtitle}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-auto pt-4 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="text-[13px] font-semibold text-ink-muted">{activeCopy.switchPrompt}</span>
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
