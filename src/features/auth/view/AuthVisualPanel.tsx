import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import EyeTracker from '@shared/ui/EyeTracker';
import { AUTH_COPY, type AuthVisualKey } from '../model/auth.model';

interface AuthVisualPanelProps {
  visualKey: AuthVisualKey;
  onAction: () => void;
  actionHref?: string;
}

const VISUAL_KEYS: AuthVisualKey[] = ['login', 'register', 'recovery'];

const STUDIO_GUARANTEES = [
  'Muestra digital sin cargo antes de prensar',
  `Producción propia en ${SITE_CONFIG.productionTime}`,
  'Seguimiento en vivo de todos tus pedidos',
] as const;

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
          className="w-3.5 h-3.5 shrink-0 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-x-0.5"
          aria-hidden="true"
        />
      )}
      <span>{activeCopy.switchCta}</span>
      {isGoingToRegister && (
        <ArrowRight
          className="w-3.5 h-3.5 shrink-0 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      )}
    </>
  );

  const ctaClasses =
    'group shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full bg-surface-lowest text-ink px-4.5 text-xs font-semibold hover:bg-primary hover:text-on-primary active:scale-[0.97] transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white cursor-pointer';

  return (
    <aside className="relative h-full w-full bg-ink text-on-primary overflow-x-hidden overflow-y-auto flex flex-col justify-between p-8 xl:p-11">
      {/* Full-Bleed Studio Photography with Crossfade */}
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
            className={`absolute inset-0 w-full h-full object-cover transition-[opacity,transform] duration-500 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
              isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03]'
            }`}
          />
        );
      })}

      {/* Editorial Press-Ink Depth Scrim */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/60 via-ink/15 via-25% to-ink to-70%"
        aria-hidden="true"
      />

      {/* Top Brand Bar */}
      <div className="relative z-10 flex items-center justify-between gap-4">
        <a
          href="/"
          translate="no"
          className="inline-flex items-center gap-2.5 py-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          <span className="inline-flex items-center shrink-0 -rotate-9">
            <EyeTracker
              size={35}
              shape="Cube"
              eyes="Slant"
              eyeScale={1.35}
              follow={38}
              bounce={35}
              within="body"
            />
          </span>
          <span className="font-display text-2xl font-extrabold tracking-[-0.03em] text-on-primary">
            {SITE_CONFIG.brandName}
          </span>
        </a>

        <a
          href="/"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-white/20 bg-white/[0.06] text-xs font-semibold text-white/90 hover:bg-white/[0.14] hover:border-white/40 active:scale-[0.97] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Volver a la tienda</span>
        </a>
      </div>

      {/* Bottom Editorial Voice & Workshop Proof */}
      <div className="relative z-10 flex flex-col gap-6 mt-auto pt-16">
        <div className="relative grid items-end">
          {VISUAL_KEYS.map((key) => {
            const copy = AUTH_COPY[key];
            const isActive = visualKey === key;
            return (
              <div
                key={key}
                aria-hidden={!isActive}
                className={`col-start-1 row-start-1 flex flex-col gap-3 transition-[opacity,transform] duration-250 ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                  isActive
                    ? 'opacity-100 translate-y-0 pointer-events-auto'
                    : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                <h2 className="font-display text-[30px] xl:text-[36px] leading-[1.06] font-extrabold tracking-[-0.03em] text-on-primary text-balance">
                  {copy.title}
                </h2>
                <p className="text-[14.5px] leading-[1.65] tracking-[0.005em] text-white/95 max-w-[40ch] text-pretty">
                  {copy.subtitle}
                </p>
              </div>
            );
          })}
        </div>

        <ul className="flex [@media(max-height:780px)]:hidden flex-col gap-2.5 pt-5 border-t border-white/14">
          {STUDIO_GUARANTEES.map((item) => (
            <li key={item} className="flex items-center gap-2.5 text-xs font-medium text-white/82">
              <span
                className="w-4.5 h-4.5 rounded-full bg-white/12 text-white inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Check className="w-2.5 h-2.5 stroke-[2.8]" />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="pt-5 border-t border-white/14 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-white/70">{activeCopy.switchPrompt}</span>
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

      {/* Bottom Calibrated CMYK Seam */}
      <div className="absolute inset-x-0 bottom-0 h-[3px] cmyk-bar z-20" aria-hidden="true" />
    </aside>
  );
}
