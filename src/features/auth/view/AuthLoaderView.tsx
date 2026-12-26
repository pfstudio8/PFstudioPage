import { useEffect, type CSSProperties } from 'react';
import { useAuthSession } from '../controller/auth.controller';
import { getAuthLoaderCopy } from '../model/auth.model';
import './AuthLoaderView.css';

const BRAND_LETTERS = 'PFSTUDIO'.split('');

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
      aria-label={`${copy.eyebrow}, PFSTUDIO`}
      data-loader-mode={transition.kind}
      className={`pf-orbit-loader fixed inset-0 z-[100] ${transition.exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 pf-orbit-enter'}`}
    >
      <div className="pf-orbit-content">
        <div className="pf-orbit-emblem" aria-hidden="true" translate="no">
          <div className="pf-orbit-track" />
          <div className={`pf-orbit-ring ${isLogout ? 'pf-orbit-reverse' : 'pf-orbit-forward'}`}>
            {BRAND_LETTERS.map((letter, index) => (
              <span
                key={letter}
                data-pf-letter={letter}
                className="pf-orbit-slot"
                style={{
                  '--angle': `${index * 45}deg`,
                  '--letter-delay': `${(isLogout ? 7 - index : index) * 36}ms`,
                } as CSSProperties}
              >
                <span className="pf-orbit-letter">{letter}</span>
              </span>
            ))}
          </div>
          <div className="pf-orbit-core">
            <svg width="60" height="60" viewBox="0 0 64 64" fill="none">
              <rect x="9" y="9" width="46" height="46" rx="12" transform="rotate(-8 32 32)" fill="currentColor" />
              <rect x="23" y="26" width="5.5" height="12" rx="2.75" fill="white" transform="rotate(-8 25.75 32)" />
              <rect x="36" y="26" width="5.5" height="12" rx="2.75" fill="white" transform="rotate(-8 38.75 32)" />
            </svg>
          </div>
        </div>
        <p className="pf-orbit-message">{copy.message}</p>
        <p className="pf-orbit-status">{copy.eyebrow}<span aria-hidden="true">…</span></p>
      </div>
    </div>
  );
}
