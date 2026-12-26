import { useEffect } from 'react';
import { useAuthSession } from '../controller/auth.controller';
import { getAuthLoaderCopy } from '../model/auth.model';
import './AuthLoaderView.css';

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
      aria-label={`${copy.eyebrow}, PFSTUDIO`}
      data-loader-mode={transition.kind}
      className={`pf-print-loader fixed inset-0 z-[100] ${transition.exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 animate-pf-loader-in'}`}
    >
      <div className="pf-print-grid" aria-hidden="true" />
      <div className="pf-print-top" aria-hidden="true">
        <span>PF / STUDIO</span><span>{isLogout ? '02 / OUT' : '01 / IN'}</span>
      </div>
      <div className="pf-print-center">
        <div className="pf-print-status"><span aria-hidden="true" />{copy.eyebrow}</div>
        <div className="pf-print-word" translate="no" aria-label="PFSTUDIO">
          {BRAND_LETTERS.map((item, idx) => (
            <span key={item.char} data-pf-letter={item.char} aria-hidden="true" className="pf-print-mask">
              <span style={{ animationDelay: `${60 + (isLogout ? BRAND_LETTERS.length - 1 - idx : idx) * 52}ms` }}
                className={isLogout ? 'pf-letter-release' : 'pf-letter-imprint'}>{item.char}</span>
            </span>
          ))}
        </div>
        <div className="pf-print-rail" aria-hidden="true">
          <span className={isLogout ? 'pf-heat-sweep-out' : 'pf-heat-sweep-in'} />
        </div>
        <p className="pf-print-message">{copy.message}</p>
        <p className="pf-print-detail">{copy.submessage}</p>
      </div>
      <div className="pf-print-bottom" aria-hidden="true">
        <span>FORMOSA / ARGENTINA</span>
        <span className="pf-print-swatches"><i/><i/><i/><i/></span>
      </div>
    </div>
  );
}
