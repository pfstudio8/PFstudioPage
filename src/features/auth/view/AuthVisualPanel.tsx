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
    return <Award className="w-[15px] h-[15px] text-auth-primary shrink-0" aria-hidden="true" />;
  }
  if (icon === 'lock') {
    return <LockKeyhole className="w-[15px] h-[15px] text-auth-primary shrink-0" aria-hidden="true" />;
  }
  return <BadgeCheck className="w-[15px] h-[15px] text-auth-primary shrink-0" aria-hidden="true" />;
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
        <UserPlus className="w-[18px] h-[18px] text-auth-primary shrink-0" aria-hidden="true" />
      ) : (
        <LogIn className="w-[18px] h-[18px] text-auth-primary shrink-0" aria-hidden="true" />
      )}
      <span className="text-[15px] font-semibold">{activeCopy.switchCta}</span>
    </>
  );

  const ctaClasses =
    'shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-white border border-auth-outline-variant px-6 py-3 text-auth-ink shadow-md transition-all duration-150 ease-out hover:bg-auth-surface-container hover:border-auth-primary/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-auth-ink cursor-pointer';

  return (
    <aside className="relative overflow-hidden h-full w-full min-h-[400px] lg:min-h-0 p-6 md:p-8 lg:p-12 flex flex-col justify-between gap-6 font-auth-body bg-auth-ink">
      {/* Static Full-bleed Studio Backdrop Image Stack (no hover/parallax motion) */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {VISUAL_KEYS.map((key) => {
          const copy = AUTH_COPY[key];
          const isActive = visualKey === key;
          return (
            <img
              key={key}
              src={copy.image}
              alt={copy.imageAlt}
              fetchPriority="low"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-out ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
            />
          );
        })}
      </div>

      {/* Warm Deep Studio Gradient Overlay */}
      <div
        className="absolute inset-0 bg-gradient-to-t from-auth-ink/90 via-auth-ink/45 to-auth-ink/15 pointer-events-none"
        aria-hidden="true"
      />

      {/* Top Floating Badge */}
      <div className="relative z-10 inline-flex items-center gap-1.5 self-start rounded-full bg-white/92 backdrop-blur-xs px-4 py-1.5 text-auth-ink shadow-sm">
        {renderBadgeIcon(activeCopy.badgeIcon)}
        <span className="text-xs font-medium tracking-[0.1px]">{activeCopy.badgeLabel}</span>
      </div>

      {/* Bottom Copy & Switch Bar */}
      <div className="relative z-10 flex flex-col gap-6 mt-auto pt-12">
        <div className="relative grid">
          {VISUAL_KEYS.map((key) => {
            const copy = AUTH_COPY[key];
            const isActive = visualKey === key;
            return (
              <div
                key={key}
                aria-hidden={!isActive}
                className={`col-start-1 row-start-1 flex flex-col gap-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isActive
                    ? 'opacity-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                <h2 className="font-auth-headline text-[30px] xl:text-[32px] leading-[38px] tracking-[-0.25px] text-white text-balance">
                  {copy.title}
                </h2>
                <p className="text-[15px] xl:text-base leading-6 text-white/90 text-pretty max-w-prose">
                  {copy.subtitle}
                </p>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-white/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <span className="text-[13px] font-semibold text-white/85">{activeCopy.switchPrompt}</span>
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
