import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, Headphones, Loader2,
  Mail, MailCheck, Phone, RefreshCw, Sparkles, User,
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
      <h1 tabIndex={-1}>
        {title}
        <svg viewBox="0 0 42 40" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 21 10 4M17 25 32 9M22 36 39 31" />
        </svg>
      </h1>
      <p>{children}</p>
    </header>
  );
}

function TextField({ id, label, type, value, onChange, placeholder }: {
  id: string;
  label: string;
  type: 'name' | 'email' | 'tel';
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const Icon = type === 'name' ? User : type === 'tel' ? Phone : Mail;
  return (
    <div className="access-field">
      <label htmlFor={id}>{label} {type === 'tel' && <span>(opcional)</span>}</label>
      <div className="access-control">
        <Icon size={19} aria-hidden="true" />
        <input
          id={id} name={type === 'tel' ? 'whatsapp' : type}
          autoComplete={type} type={type === 'name' ? 'text' : type}
          spellCheck={false} required={type !== 'tel'} value={value}
          placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return children ? <p className="access-error" role="alert">{children}</p> : null;
}

function DeliveryNotice({ delivery }: { delivery: EmailDeliveryInfo | null }) {
  if (!delivery || delivery.estado === 'enviado_smtp') return null;
  return <Notice>{delivery.errorDetalle || 'El envío de correo no está disponible en este momento.'}</Notice>;
}

function Submit({ pending, label, busy }: { pending: boolean; label: string; busy: string }) {
  return (
    <button type="submit" className="access-submit" disabled={pending}>
      {pending ? <><Loader2 size={19} className="animate-spin" aria-hidden="true" />{busy}</>
        : <>{label}<ArrowRight size={20} aria-hidden="true" /></>}
    </button>
  );
}

function Login({ ctrl }: { ctrl: Controller }) {
  return (
    <>
      <Heading title="¡Hola de nuevo!">Iniciá sesión para acceder a tus pedidos.</Heading>
      <form onSubmit={ctrl.handleLoginSubmit} noValidate>
        <TextField id="login-email" type="email" label="Correo electrónico" value={ctrl.loginEmail}
          onChange={ctrl.setLoginEmail} placeholder="vos@ejemplo.com" />
        <PasswordField id="login-pass" name="password" label="Contraseña"
          value={ctrl.loginPassword} onChange={ctrl.setLoginPassword} visible={ctrl.showLoginPassword}
          onToggleVisible={ctrl.toggleShowLoginPassword} autoComplete="current-password"
          placeholder="Tu contraseña" capsLockOn={ctrl.capsLockOn} onKeyCheck={ctrl.handleCapsLockCheck} />
        <div className="access-options">
          <label className="access-remember">
            <input name="rememberMe" type="checkbox" checked={ctrl.rememberMe}
              onChange={(e) => ctrl.setRememberMe(e.target.checked)} />
            Recordarme
          </label>
          <button className="access-link" type="button" onClick={ctrl.openRecovery} disabled={ctrl.submitting}>
            ¿Olvidaste tu contraseña?
          </button>
        </div>
        <Notice>{ctrl.loginError}</Notice>
        <Submit pending={ctrl.submitting} label="Iniciar sesión" busy="Ingresando…" />
      </form>
    </>
  );
}

const requirements = { length: 'Mín. 8 caracteres', case: 'Mayúscula y minúscula', special: 'Un símbolo' };

function Register({ ctrl }: { ctrl: Controller }) {
  return (
    <>
      <Heading title="Creá tu cuenta">Registrate para seguir y repetir tus pedidos.</Heading>
      <form onSubmit={ctrl.handleRegisterSubmit} noValidate>
        <div className="access-pair">
          <TextField id="reg-name" label="Nombre completo" type="name" value={ctrl.regName}
            onChange={ctrl.setRegName} placeholder="Ej. Ana Pérez" />
          <TextField id="reg-wa" label="WhatsApp" type="tel" value={ctrl.regWhatsapp}
            onChange={ctrl.setRegWhatsapp} placeholder="+54 9 11…" />
        </div>
        <TextField id="reg-email" label="Correo electrónico" type="email" value={ctrl.regEmail}
          onChange={ctrl.setRegEmail} placeholder="vos@ejemplo.com" />
        <div className="access-password">
          <PasswordField id="reg-pass" name="password" label="Contraseña" placeholder="Creá una contraseña"
            value={ctrl.regPassword} onChange={ctrl.setRegPassword} visible={ctrl.showRegPassword}
            onToggleVisible={ctrl.toggleShowRegPassword} autoComplete="new-password"
            capsLockOn={ctrl.capsLockOn} onKeyCheck={ctrl.handleCapsLockCheck}
            labelAction={
              <button type="button" onClick={ctrl.handleSuggestPassword} className="access-link">
                {ctrl.generatedCopied ? <><Check size={15} /> Copiada</> : <><Sparkles size={15} /> Sugerir clave</>}
              </button>
            }
          />
          <div className="access-strength">
            <div role="meter" aria-label="Seguridad de la contraseña" aria-valuemin={0} aria-valuemax={4}
              aria-valuenow={ctrl.passwordStrength.score} aria-valuetext={ctrl.passwordStrength.label || 'Sin contraseña'}>
              <div style={{ transform: `scaleX(${ctrl.passwordStrength.score / 4})` }} data-valid={ctrl.passwordStrength.isValid} />
            </div>
            <ul aria-label="Requisitos de la contraseña">
              {ctrl.passwordStrength.checks.map(({ id, met }) => (
                <li key={id} data-met={met}>
                  {met ? <CheckCircle2 size={13} aria-hidden="true" /> : <Circle size={12} aria-hidden="true" />}
                  <span className="sr-only">{met ? 'Cumplido' : 'Pendiente'}</span>{requirements[id]}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <PasswordField id="reg-confirm" name="confirmPassword" label="Repetir contraseña" placeholder="Repetí tu clave"
          value={ctrl.regConfirmPassword} onChange={ctrl.setRegConfirmPassword} visible={ctrl.showRegConfirmPassword}
          onToggleVisible={ctrl.toggleShowRegConfirmPassword} autoComplete="new-password"
          hasError={ctrl.passwordsMismatch}
          labelAction={
            <span className="access-match" role="status" data-error={ctrl.passwordsMismatch}>
              {ctrl.passwordsMatch ? 'Coinciden' : ctrl.passwordsMismatch ? 'No coinciden' : ''}
            </span>
          }
        />
        <Notice>{ctrl.regError}</Notice>
        <Submit pending={ctrl.submitting} label="Crear mi cuenta" busy="Creando cuenta…" />
      </form>
    </>
  );
}

function Recovery({ ctrl }: { ctrl: Controller }) {
  return (
    <>
      <button className="access-link" type="button" onClick={ctrl.closeRecovery} disabled={ctrl.submitting}>
        <ArrowLeft size={17} aria-hidden="true" /> Volver a iniciar sesión
      </button>
      {ctrl.recoverySent ? (
        <>
          <Heading title="Revisá tu correo">{ctrl.recoveryMessage}</Heading>
          <DeliveryNotice delivery={ctrl.recoveryDelivery} />
          <p className="access-note" role="status">Si no encontrás el enlace, revisá la carpeta de spam o promociones.</p>
          <button type="button" className="access-link" onClick={ctrl.openRecovery}>Intentar con otro correo</button>
        </>
      ) : (
        <>
          <Heading title="Recuperá tu clave">Ingresá tu correo para recibir un enlace y elegir una contraseña nueva.</Heading>
          <form onSubmit={ctrl.handleRecoverySubmit} noValidate>
            <TextField id="rec-email" label="Correo electrónico" type="email" value={ctrl.recoveryEmail}
              onChange={ctrl.setRecoveryEmail} placeholder="vos@ejemplo.com" />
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
    <>
      <MailCheck size={35} className="text-primary" aria-hidden="true" />
      <Heading title="Confirmá tu correo">Ingresá el código de 6 dígitos para activar tu cuenta de <strong>{email}</strong>.</Heading>
      <Otp length={6} corner={11} verifiedLabel="Verificado" lockOnVerified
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
      <DeliveryNotice delivery={ctrl.regSuccessEmail ? ctrl.regDelivery : ctrl.resendDelivery} />
      <div className="access-options">
        <button type="button" className="access-link" disabled={ctrl.submitting || checking}
          onClick={() => ctrl.handleResendVerification(email)}>
          <RefreshCw size={15} aria-hidden="true" /> Reenviar código
        </button>
        <button type="button" className="access-link" disabled={ctrl.submitting || checking}
          onClick={ctrl.resetRegistrationSuccess}>Volver al acceso</button>
      </div>
    </>
  );
}

export default function AuthSlideView() {
  const ctrl = useAuthFormController();
  const register = ctrl.mode === 'register';
  const verifying = !!ctrl.regSuccessEmail || ctrl.needsEmailVerification;
  const special = verifying || ctrl.isRecoveryOpen;
  const [animated, setAnimated] = useState(false);
  const card = useRef<HTMLElement>(null);
  const step = verifying ? 'verify' : ctrl.recoverySent ? 'sent' : ctrl.isRecoveryOpen ? 'recovery' : ctrl.mode;


  const previousStep = useRef(step);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const title = card.current?.querySelector<HTMLElement>('.access-pane:not([inert]) h1');
    title?.focus({ preventScroll: true });
    if (card.current && card.current.getBoundingClientRect().top < 0) {
      card.current.scrollIntoView({ block: 'start' });
    }
  }, [step]);

  if (ctrl.hydrated && ctrl.verifiedWithServer && ctrl.user && !ctrl.transition) return null;

  function changeMode() {
    setAnimated(true);
    if (ctrl.isRecoveryOpen) ctrl.closeRecovery();
    else ctrl.switchMode(register ? 'login' : 'register');
  }

  return (
    <div className="min-h-screen studio-access">
      <header className="access-bar">
        <a href="/" className="access-brand" translate="no">
          <span className="logo-test" aria-hidden="true">
            <EyeTracker size={36} shape="Cube" eyes="Slant" eyeScale={1.55} follow={38} bounce={35} within="body" />
          </span>
          {SITE_CONFIG.brandName}
        </a>
        <a className="access-home" href="/"><ArrowLeft size={17} aria-hidden="true" /> Volver a la tienda</a>
      </header>
      <main ref={card} id="contenido-principal" className="access-card" data-register={register} data-animated={animated}>
        {!special && (
          <div className="access-toggle" role="group" aria-label="Modo de acceso">
            <button type="button" aria-pressed={!register} disabled={ctrl.submitting} onClick={() => register && changeMode()}>Iniciar sesión</button>
            <button type="button" aria-pressed={register} disabled={ctrl.submitting} onClick={() => !register && changeMode()}>Crear cuenta</button>
          </div>
        )}
        <div className="access-slides">
          <section className="access-pane access-login" inert={register} aria-label="Iniciar sesión">
            <div className="access-content" key={register ? 'login' : step}>
              {!register && verifying ? <Verification ctrl={ctrl} />
                : ctrl.isRecoveryOpen ? <Recovery ctrl={ctrl} /> : <Login ctrl={ctrl} />}
            </div>
          </section>
          <section className="access-pane access-register" inert={!register} aria-label="Crear cuenta">
            <div className="access-content" key={register ? step : 'register'}>
              {register && verifying ? <Verification ctrl={ctrl} /> : <Register ctrl={ctrl} />}
            </div>
          </section>
          <AuthVisualPanel visualKey={ctrl.isRecoveryOpen ? 'recovery' : ctrl.mode}
            verifying={verifying} onAction={changeMode} disabled={ctrl.submitting} />
        </div>
      </main>
      <footer className="access-help">
        <Headphones size={17} aria-hidden="true" />
        ¿Necesitás ayuda?
        <a href={buildDirectWhatsAppUrl('Hola PFstudio, necesito ayuda para acceder a mi cuenta.')}
          target="_blank" rel="noopener noreferrer">Contactanos</a>
      </footer>
    </div>
  );
}
