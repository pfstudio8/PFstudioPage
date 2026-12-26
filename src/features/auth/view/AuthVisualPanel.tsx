import { ArrowLeft } from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import EyeTracker from '@shared/ui/EyeTracker';
import { type AuthVisualKey } from '../model/auth.model';
import './AuthVisualPanel.css';

interface AuthVisualPanelProps {
  visualKey: AuthVisualKey;
  onAction?: () => void;
  actionHref?: string;
  disabled?: boolean;
  verifying?: boolean;
  showBrandHeader?: boolean;
}

const SCENES: Record<AuthVisualKey, { src: string; line: string }> = {
  login: {
    src: '/images/auth-login-visual.jpg',
    line: 'Sublimación HD a pedido, con muestra digital antes de imprimir.',
  },
  register: {
    src: '/images/auth-register-visual.jpg',
    line: 'Desde una unidad o por mayor, sin pedido mínimo.',
  },
  recovery: {
    src: '/images/auth-recovery-visual.jpg',
    line: 'Recuperá tu acceso para seguir tus pedidos y diseños.',
  },
};

export default function AuthVisualPanel({
  visualKey,
  actionHref,
  verifying,
  showBrandHeader = false,
}: AuthVisualPanelProps) {
  const caption = verifying
    ? 'Confirmá tu correo para activar tu cuenta.'
    : SCENES[visualKey].line;

  return (
    <aside className="studio-art" data-scene={visualKey}>
      <div className="studio-art-backdrop" aria-hidden="true">
        {(Object.keys(SCENES) as AuthVisualKey[]).map((key) => (
          <img
            key={key}
            src={SCENES[key].src}
            alt=""
            width={1200}
            height={900}
            decoding="async"
            fetchPriority="low"
            className="studio-art-photo"
            data-active={visualKey === key ? 'true' : 'false'}
          />
        ))}
        <div className="studio-art-scrim" />
      </div>

      <div className="studio-art-top">
        {showBrandHeader ? (
          <a href="/" className="studio-art-brand" translate="no">
            <span className="logo-test studio-art-mark" aria-hidden="true">
              <EyeTracker
                size={32}
                shape="Cube"
                eyes="Slant"
                eyeScale={1.55}
                follow={38}
                bounce={35}
                within="body"
              />
            </span>
            <span>{SITE_CONFIG.brandName}</span>
          </a>
        ) : (
          <span className="studio-art-brand" translate="no">
            {SITE_CONFIG.brandName}
          </span>
        )}
      </div>

      <div className="studio-art-footer">
        <p className="studio-art-line" key={`${visualKey}-${verifying ? 'v' : 'n'}`}>
          {caption}
        </p>
        <div className="studio-art-accent cmyk-bar" aria-hidden="true" />
        {!verifying && actionHref && (
          <a className="studio-switch" href={actionHref}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Volver al inicio de sesión</span>
          </a>
        )}
      </div>
    </aside>
  );
}
