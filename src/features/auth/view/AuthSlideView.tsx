import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  CircleAlert,
  Loader2,
  Mail,
  MailCheck,
  Phone,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import EyeTracker from '@shared/ui/EyeTracker';
import { notifyError, notifySuccess } from '@shared/ui/notifications';
import { verifyEmailOtpAccount } from '../controller/auth.controller';
import { useAuthFormController } from '../controller/useAuthFormController';
import type { EmailDeliveryInfo } from '../model/auth.model';
import AuthVisualPanel from './AuthVisualPanel';
import { Otp } from './Otp';
import PasswordField from './PasswordField';
import './AuthSlideView.css';

type Controller = ReturnType<typeof useAuthFormController>;

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="access-heading">
      <h1 tabIndex={-1}>{title}</h1>
      <p>{children}</p>
    </header>
  );
}

function TextField({
  id,
  label,
  type,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  type: 'name' | 'email' | 'tel';
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const Icon = type === 'name' ? User : type === 'tel' ? Phone : Mail;
  const inputMode = type === 'email' ? 'email' : type === 'tel' ? 'tel' : undefined;

  return (
    <div className="access-field">
      <label htmlFor={id}>
        {label}
        {type === 'tel' && <span className="access-optional"> (opcional)</span>}
      </label>
      <div className="access-control">
        <Icon size={16} strokeWidth={1.65} aria-hidden="true" />
        <input
          id={id}
          name={type === 'tel' ? 'whatsapp' : type}
          autoComplete={type}
          type={type === 'name' ? 'text' : type}
          inputMode={inputMode}
          spellCheck={false}
          required={type !== 'tel'}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="access-error" role="alert">
      <CircleAlert size={15} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function DeliveryNotice({ delivery }: { delivery: EmailDeliveryInfo | null }) {
  if (!delivery || delivery.estado === 'enviado_smtp') return null;
  return <Notice>{delivery.errorDetalle || 'El envío de correo no está disponible en este momento.'}</Notice>;
}

function Submit({ pending, label, busy }: { pending: boolean; label: string; busy: string }) {
  return (
    <button type="submit" className="access-submit" disabled={pending}>
      {pending ? (
        <>
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          <span>{busy}</span>
        </>
      ) : (
        <><span>{label}</span><ArrowRight size={17} aria-hidden="true" /></>
      )}
    </button>
  );
}

function Login({ ctrl }: { ctrl: Controller }) {
  return (
    <>
      <Heading title="¡Qué bueno verte!">
        Ingresá para ver tus pedidos y muestras digitales.
      </Heading>
      <form method="post" onSubmit={ctrl.handleLoginSubmit} noValidate>
        <TextField
          id="login-email"
          type="email"
          label="Correo electrónico"
          value={ctrl.loginEmail}
          onChange={ctrl.setLoginEmail}
          placeholder="vos@ejemplo.com…"
        />
        <PasswordField
          id="login-pass"
          name="password"
          label="Contraseña"
          value={ctrl.loginPassword}
          onChange={ctrl.setLoginPassword}
          visible={ctrl.showLoginPassword}
          onToggleVisible={ctrl.toggleShowLoginPassword}
          autoComplete="current-password"
          placeholder="Tu contraseña…"
          capsLockOn={ctrl.capsLockOn}
          onKeyCheck={ctrl.handleCapsLockCheck}
        />
        {ctrl.requiresAdminOtp && (
          <div className="access-field">
            <label htmlFor="login-admin-otp">Código de autenticación (6 dígitos)</label>
            <div className="access-control">
              <input id="login-admin-otp" name="adminOtp" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={ctrl.adminOtp} onChange={(e) => ctrl.setAdminOtp(e.target.value)} required />
            </div>
          </div>
        )}
        <div className="access-options">
          <label className="access-remember">
            <input
              name="rememberMe"
              type="checkbox"
              checked={ctrl.rememberMe}
              onChange={(e) => ctrl.setRememberMe(e.target.checked)}
            />
            <span>Recordarme</span>
          </label>
          <button
            className="access-link"
            type="button"
            onClick={ctrl.openRecovery}
            disabled={ctrl.submitting}
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>
        <Notice>{ctrl.loginError}</Notice>
        <Submit pending={ctrl.submitting} label="Iniciar sesión" busy="Ingresando…" />
      </form>
    </>
  );
}

const REQUIREMENTS = {
  length: '8+ caracteres',
  case: 'Mayúscula y minúscula',
  special: 'Un símbolo',
} as const;

const STRENGTH_SEGMENTS = [1, 2, 3, 4] as const;

function Register({ ctrl }: { ctrl: Controller }) {
  const { score, label, isValid, checks } = ctrl.passwordStrength;
  const strengthTone =
    score >= 3 ? 'strong' : score === 2 ? 'medium' : score === 1 ? 'weak' : 'empty';

  return (
    <>
      <Heading title="Creá tu cuenta">
        Registrate gratis para seguir tus pedidos y guardar diseños.
      </Heading>
      <form method="post" onSubmit={ctrl.handleRegisterSubmit} noValidate>
        <div className="access-pair">
          <TextField
            id="reg-name"
            label="Nombre"
            type="name"
            value={ctrl.regName}
            onChange={ctrl.setRegName}
            placeholder="Ana Pérez…"
          />
          <TextField
            id="reg-wa"
            label="WhatsApp"
            type="tel"
            value={ctrl.regWhatsapp}
            onChange={ctrl.setRegWhatsapp}
            placeholder="+54 9 11…"
          />
        </div>
        <TextField
          id="reg-email"
          label="Correo electrónico"
          type="email"
          value={ctrl.regEmail}
          onChange={ctrl.setRegEmail}
          placeholder="vos@ejemplo.com…"
        />
        <div className="access-password">
          <PasswordField
            id="reg-pass"
            name="password"
            label="Contraseña"
            placeholder="Creá una contraseña…"
            value={ctrl.regPassword}
            onChange={ctrl.setRegPassword}
            visible={ctrl.showRegPassword}
            onToggleVisible={ctrl.toggleShowRegPassword}
            autoComplete="new-password"
            capsLockOn={ctrl.capsLockOn}
            onKeyCheck={ctrl.handleCapsLockCheck}
            labelAction={
              <button
                type="button"
                onClick={ctrl.handleSuggestPassword}
                className="access-suggest"
                data-copied={ctrl.generatedCopied ? 'true' : 'false'}
              >
                {ctrl.generatedCopied ? (
                  <>
                    <Check size={13} aria-hidden="true" />
                    <span>Copiada</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} aria-hidden="true" />
                    <span>Sugerir clave</span>
                  </>
                )}
              </button>
            }
          />
          <div className="access-strength" data-tone={strengthTone}>
            <div className="access-strength-row">
              <div
                className="access-strength-bars"
                role="meter"
                aria-label="Seguridad de la contraseña"
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={score}
                aria-valuetext={label || 'Sin contraseña'}
              >
                {STRENGTH_SEGMENTS.map((step) => (
                  <span
                    key={step}
                    className="access-strength-seg"
                    data-filled={score >= step ? 'true' : 'false'}
                    data-valid={isValid ? 'true' : 'false'}
                  />
                ))}
              </div>
              {label && (
                <span className="access-strength-label" aria-live="polite">
                  {label}
                </span>
              )}
            </div>
            <ul className="access-checks" aria-label="Requisitos de la contraseña">
              {checks.map(({ id, met }) => (
                <li key={id} data-met={met ? 'true' : 'false'}>
                  {met ? (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  ) : (
                    <Circle size={11} aria-hidden="true" />
                  )}
                  <span className="sr-only">{met ? 'Cumplido: ' : 'Pendiente: '}</span>
                  <span>{REQUIREMENTS[id]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <PasswordField
          id="reg-confirm"
          name="confirmPassword"
          label="Repetir contraseña"
          placeholder="Repetí tu clave…"
          value={ctrl.regConfirmPassword}
          onChange={ctrl.setRegConfirmPassword}
          visible={ctrl.showRegConfirmPassword}
          onToggleVisible={ctrl.toggleShowRegConfirmPassword}
          autoComplete="new-password"
          hasError={ctrl.passwordsMismatch}
          labelAction={
            <span
              className="access-match"
              role="status"
              data-error={ctrl.passwordsMismatch ? 'true' : 'false'}
            >
              {ctrl.passwordsMatch ? 'Coinciden' : ctrl.passwordsMismatch ? 'No coinciden' : ''}
            </span>
          }
        />
        <Notice>{ctrl.regError}</Notice>
        <Submit pending={ctrl.submitting} label="Crear cuenta" busy="Creando cuenta…" />
      </form>
    </>
  );
}

function Recovery({ ctrl }: { ctrl: Controller }) {
  return (
    <>
      <button
        className="access-back-inline"
        type="button"
        onClick={ctrl.closeRecovery}
        disabled={ctrl.submitting}
      >
        <ArrowLeft size={15} aria-hidden="true" />
        <span>Volver a iniciar sesión</span>
      </button>
      {ctrl.recoverySent ? (
        <div className="access-sent-box">
          <div className="access-icon-badge" aria-hidden="true">
            <MailCheck size={22} strokeWidth={1.75} />
          </div>
          <Heading title="Revisá tu correo">{ctrl.recoveryMessage}</Heading>
          <DeliveryNotice delivery={ctrl.recoveryDelivery} />
          <p className="access-note" role="status">
            Si no encontrás el enlace en unos minutos, revisá spam o promociones.
          </p>
          <button type="button" className="access-link" onClick={ctrl.openRecovery}>
            Intentar con otro correo
          </button>
        </div>
      ) : (
        <>
          <Heading title="Recuperá tu clave">
            Te enviamos un enlace para elegir una contraseña nueva.
          </Heading>
          <form method="post" onSubmit={ctrl.handleRecoverySubmit} noValidate>
            <TextField
              id="rec-email"
              label="Correo electrónico"
              type="email"
              value={ctrl.recoveryEmail}
              onChange={ctrl.setRecoveryEmail}
              placeholder="vos@ejemplo.com…"
            />
            <Notice>{ctrl.recoveryError}</Notice>
            <Submit pending={ctrl.submitting} label="Enviar enlace" busy="Enviando enlace…" />
          </form>
        </>
      )}
    </>
  );
}

function Verification({ ctrl }: { ctrl: Controller }) {
  const [checking, setChecking] = useState(false);
  const email = ctrl.regSuccessEmail || ctrl.loginEmail;
  return (
    <div className="access-verify">
      <div className="access-icon-badge" aria-hidden="true">
        <MailCheck size={22} strokeWidth={1.75} />
      </div>
      <Heading title="Confirmá tu correo">
        Ingresá el código de 6 dígitos enviado a <strong>{email}</strong>.
      </Heading>
      <div className="access-otp-wrap">
        <Otp
          length={6}
          corner={11}
          verifiedLabel="Verificado"
          lockOnVerified
          onVerify={async (code) => {
            if (ctrl.submitting) return false;
            setChecking(true);
            const result = await verifyEmailOtpAccount(email, code);
            if (!result.ok) {
              setChecking(false);
              notifyError('No pudimos verificar el código', result.error);
              return false;
            }
            notifySuccess('Correo verificado', 'Ingresando a tu cuenta…');
            ctrl.completeVerificationLogin(result.user);
            return true;
          }}
        />
      </div>
      <DeliveryNotice delivery={ctrl.regSuccessEmail ? ctrl.regDelivery : ctrl.resendDelivery} />
      <div className="access-options">
        <button
          type="button"
          className="access-link"
          disabled={ctrl.submitting || checking}
          onClick={() => ctrl.handleResendVerification(email)}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Reenviar código</span>
        </button>
        <button
          type="button"
          className="access-link"
          disabled={ctrl.submitting || checking}
          onClick={ctrl.resetRegistrationSuccess}
        >
          Volver al acceso
        </button>
      </div>
    </div>
  );
}

export default function AuthSlideView() {
  const ctrl = useAuthFormController();
  const register = ctrl.mode === 'register';
  const verifying = !!ctrl.regSuccessEmail || ctrl.needsEmailVerification;
  const special = verifying || ctrl.isRecoveryOpen;
  const [animated, setAnimated] = useState(false);
  const workspaceRef = useRef<HTMLElement>(null);
  const step = verifying
    ? 'verify'
    : ctrl.recoverySent
      ? 'sent'
      : ctrl.isRecoveryOpen
        ? 'recovery'
        : ctrl.mode;

  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const title = workspaceRef.current?.querySelector<HTMLElement>('.access-pane:not([inert]) h1');
    title?.focus({ preventScroll: true });
    if (workspaceRef.current && workspaceRef.current.getBoundingClientRect().top < 0) {
      workspaceRef.current.scrollIntoView({ block: 'start' });
    }
  }, [step]);

  if (ctrl.hydrated && ctrl.verifiedWithServer && ctrl.user && !ctrl.transition) return null;

  function switchTo(target: 'login' | 'register') {
    setAnimated(true);
    if (ctrl.isRecoveryOpen) ctrl.closeRecovery();
    ctrl.switchMode(target);
  }

  return (
    <div className="min-h-screen studio-access" data-register={register} data-animated={animated}>
      <div className="access-card">
      <div className="access-workspace">
        <header className="access-bar">
          <a href="/" className="access-brand" translate="no">
            <span className="logo-test" aria-hidden="true">
              <EyeTracker
                size={30}
                eyeScale={1.55}
                follow={38}
                bounce={35}
                within="body"
              />
            </span>
            <span>{SITE_CONFIG.brandName}</span>
          </a>

          <a className="access-home" href="/">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Volver a la tienda</span>
          </a>
        </header>

        <main ref={workspaceRef} id="contenido-principal" className="access-main">
          <div className="access-sheet">
            {!special && (
              <div
                className="access-toggle"
                role="group"
                aria-label="Modo de acceso"
                data-active={register ? 'register' : 'login'}
              >
                <span className="access-toggle-thumb" aria-hidden="true" />
                <button
                  type="button"
                  aria-pressed={!register}
                  disabled={ctrl.submitting}
                  onClick={() => register && switchTo('login')}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  aria-pressed={register}
                  disabled={ctrl.submitting}
                  onClick={() => !register && switchTo('register')}
                >
                  Crear cuenta
                </button>
              </div>
            )}

            <div className="access-slides">
              <section className="access-pane access-login" inert={register} aria-label="Iniciar sesión">
                <div className="access-content" key={register ? 'login' : step}>
                  {!register && verifying ? (
                    <Verification ctrl={ctrl} />
                  ) : ctrl.isRecoveryOpen ? (
                    <Recovery ctrl={ctrl} />
                  ) : (
                    <Login ctrl={ctrl} />
                  )}
                </div>
              </section>

              <section className="access-pane access-register" inert={!register} aria-label="Crear cuenta">
                <div className="access-content" key={register ? step : 'register'}>
                  {register && verifying ? (
                    <Verification ctrl={ctrl} />
                  ) : (
                    <Register ctrl={ctrl} />
                  )}
                </div>
              </section>
            </div>
          </div>
        </main>

        <footer className="access-help">
          <span>¿Necesitás ayuda?</span>
          <a
            href={buildDirectWhatsAppUrl('Hola PFstudio, necesito ayuda para acceder a mi cuenta.')}
            target="_blank"
            rel="noopener noreferrer"
          >
            Contactanos
          </a>
        </footer>
      </div>

      <div className="access-stage">
        <div
          className="access-stage-frame"
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const frame = event.currentTarget;
            const bounds = frame.getBoundingClientRect();
            if (!bounds.width || !bounds.height) return;
            const x = Math.max(-1, Math.min(1, (event.clientX - bounds.left) / bounds.width * 2 - 1));
            const y = Math.max(-1, Math.min(1, (event.clientY - bounds.top) / bounds.height * 2 - 1));
            frame.style.setProperty('--parallax-x', `${x * -12}px`);
            frame.style.setProperty('--parallax-y', `${y * -9}px`);
          }}
          onPointerLeave={(event) => {
            event.currentTarget.style.removeProperty('--parallax-x');
            event.currentTarget.style.removeProperty('--parallax-y');
          }}
        >
          <AuthVisualPanel
            visualKey={ctrl.isRecoveryOpen ? 'recovery' : ctrl.mode}
            verifying={verifying}
            compactAccess
            disabled={ctrl.submitting}
            onAction={!special ? () => switchTo(register ? 'login' : 'register') : undefined}
          />
        </div>
      </div>
      </div>
    </div>
  );
}
