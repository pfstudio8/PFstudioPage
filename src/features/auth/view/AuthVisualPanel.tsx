import { ArrowLeft, ArrowRight } from 'lucide-react';
import { AUTH_COPY, type AuthVisualKey } from '../model/auth.model';
import './AuthVisualPanel.css';

interface AuthVisualPanelProps {
  visualKey: AuthVisualKey;
  onAction?: () => void;
  actionHref?: string;
  disabled?: boolean;
  verifying?: boolean;
}

export default function AuthVisualPanel({ visualKey, onAction, actionHref, disabled, verifying }: AuthVisualPanelProps) {
  const copy = verifying ? {
    title: 'Un paso más',
    subtitle: 'Si no ves el código en tu bandeja de entrada, revisá la carpeta de spam.',
    switchCta: '',
  } : AUTH_COPY[visualKey];
  const goToRegister = visualKey === 'login';
  const action = (
    <>
      {!goToRegister && <ArrowLeft size={18} aria-hidden="true" />}
      {copy.switchCta}
      {goToRegister && <ArrowRight size={18} aria-hidden="true" />}
    </>
  );

  return (
    <aside className="studio-art" data-scene={visualKey}>
      <div className="studio-art-scene" aria-hidden="true">
        <svg className="studio-orbit" viewBox="0 0 440 360" fill="none">
          <ellipse cx="220" cy="180" rx="204" ry="104" transform="rotate(-25 220 180)" stroke="white" strokeWidth="2" />
          <ellipse cx="220" cy="180" rx="179" ry="144" transform="rotate(19 220 180)" stroke="white" strokeWidth="1.5" opacity=".6" strokeDasharray="5 8" />
          <path d="M64 63Q81 63 82 42Q84 63 101 63Q84 65 82 84Q81 65 64 63Z" fill="#ffcc23"/>
          <path d="M344 48Q365 48 367 23Q369 48 390 48Q368 50 367 74Q365 50 344 48Z" fill="white"/>
          <path d="M357 260Q371 259 372 242Q374 260 388 260Q374 262 372 278Q370 261 357 260Z" fill="#204bf5"/>
          <circle cx="53" cy="236" r="7" fill="white"/>
          <circle cx="397" cy="167" r="5.5" fill="#ffca19"/>
          <path d="M43 129 25 120M44 142 19 143M49 155 36 164" stroke="#204bf5" strokeWidth="4.5" strokeLinecap="round"/>
        </svg>
        <img className="mascot-wave" src="/images/mascota-taza.webp" width="800" height="800" fetchPriority="low" alt="" />
        <img className="mascot-gift" src="/images/mascota-pedido.webp" width="800" height="800" fetchPriority="low" alt="" />
      </div>
      <div className="studio-art-caption">
        <div className="studio-art-text" key={visualKey}>
          <h2>{copy.title}</h2>
          <p>{copy.subtitle}</p>
        </div>
        {!verifying && (actionHref ? (
          <a className="studio-switch" href={actionHref}>{action}</a>
        ) : (
          <button className="studio-switch" disabled={disabled} type="button" onClick={onAction}>{action}</button>
        ))}
      </div>
    </aside>
  );
}
