import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Check,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  LockKeyhole,
  Mail,
  MailCheck,
  MessageCircle,
  Palette,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import { notifyError, notifyInfo, notifySuccess } from '@shared/ui/notifications';
import { verifyEmailOtpAccount } from '../controller/auth.controller';
import { useAuthFormController } from '../controller/useAuthFormController';
import { AUTH_COPY, type AuthVisualKey, type EmailDeliveryInfo } from '../model/auth.model';
import AuthVisualPanel from './AuthVisualPanel';
import { Otp } from './Otp';
import PasswordField from './PasswordField';
import PasswordStrengthMeter from './PasswordStrengthMeter';

function BrandPill() {
  return (
    <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-auth-surface-container px-4 py-1 text-auth-primary">
      <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="text-xs font-medium tracking-[0.1px]">{SITE_CONFIG.brandName}</span>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function LocalEmailPreviewBox({
  delivery,
  label,
}: {
  delivery: EmailDeliveryInfo | null;
  label: string;
}) {
  if (!delivery?.previewUrl && !delivery?.previewCode) return null;
  return (
    <div className="mt-2 rounded-xl bg-white border border-auth-outline-variant/80 p-3 flex flex-col gap-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-auth-primary">
        Modo local (sin SMTP configurado)
      </p>
      {delivery.previewCode && (
        <p className="text-xs text-auth-ink-muted leading-relaxed">
          Código de 6 dígitos generado:{' '}
          <strong className="font-mono-tech text-sm tracking-[0.2em] text-auth-primary bg-auth-surface-container px-2 py-0.5 rounded-md">
            {delivery.previewCode}
          </strong>
        </p>
      )}
      {delivery.previewUrl && (
        <a
          href={delivery.previewUrl}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-auth-primary hover:underline break-all"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </a>
      )}
    </div>
  );
}

export default function AuthSlideView() {
  const ctrl = useAuthFormController();
  const [inlineOtpVerified, setInlineOtpVerified] = useState(false);
  const isRegister = ctrl.mode === 'register';
  const visualKey: AuthVisualKey = isRegister
    ? 'register'
    : ctrl.isRecoveryOpen
      ? 'recovery'
      : 'login';

  const loginTabIndex = !isRegister ? 0 : -1;
  const registerTabIndex = isRegister ? 0 : -1;

  if (ctrl.hydrated && ctrl.verifiedWithServer && ctrl.user && !ctrl.transition) {
    return null;
  }

  function handleVisualAction() {
    if (visualKey === 'recovery') {
      ctrl.closeRecovery();
    } else if (visualKey === 'register') {
      ctrl.switchMode('login');
    } else {
      ctrl.switchMode('register');
    }
  }

  function handleGoogleAuthClick(action: 'login' | 'register') {
    notifyInfo(
      action === 'login' ? 'Acceso con Google' : 'Registro con Google',
      'Para activar Google OAuth en producción configurá tus credenciales en el servidor. Mientras tanto podés ingresar con tu email.',
    );
  }

  function renderLoginSection(isMobile = false) {
    if (ctrl.isRecoveryOpen) {
      return (
        <div className="flex flex-col justify-center gap-6 h-full font-auth-body">
          <header className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <BrandPill />
              <button
                type="button"
                onClick={ctrl.closeRecovery}
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-auth-ink-muted hover:text-auth-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary rounded-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Volver</span>
              </button>
            </div>
            <h1 className="font-auth-headline text-[30px] lg:text-[32px] leading-[36px] lg:leading-[38px] tracking-[-0.25px] text-auth-ink text-balance">
              Recuperar contraseña
            </h1>
            <p className="text-sm leading-[21px] text-auth-ink-muted text-pretty max-w-prose">
              Ingresá el email asociado a tu cuenta y te enviamos un enlace seguro para crear una
              clave nueva.
            </p>
          </header>

          <form onSubmit={ctrl.handleRecoverySubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={isMobile ? 'rec-email-m' : 'rec-email-d'}
                className="text-[13px] font-semibold text-auth-ink"
              >
                Email
              </label>
              <div className="flex items-center h-12 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors duration-150">
                <span className="pl-3.5 text-auth-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-[18px] h-[18px]" />
                </span>
                <input
                  id={isMobile ? 'rec-email-m' : 'rec-email-d'}
                  type="email"
                  required
                  value={ctrl.recoveryEmail}
                  onChange={(e) => ctrl.setRecoveryEmail(e.target.value)}
                  placeholder="vos@ejemplo.com"
                  autoComplete="email"
                  inputMode="email"
                  tabIndex={isMobile ? undefined : loginTabIndex}
                  className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
                />
              </div>
            </div>

            {ctrl.recoveryError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
              >
                {ctrl.recoveryError}
              </div>
            )}

            <button
              type="submit"
              disabled={ctrl.submitting}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white shadow-md shadow-auth-primary/25 transition-all duration-150 ease-out hover:bg-auth-primary-hover hover:shadow-lg hover:shadow-auth-primary/30 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary focus-visible:ring-offset-2 cursor-pointer"
            >
              {ctrl.submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <span>Enviar enlace de recuperación</span>
                  <Send className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                </>
              )}
            </button>

            {ctrl.recoverySent && (
              <div
                role="status"
                className="rounded-2xl bg-auth-surface-low border border-auth-outline-variant/60 p-4 flex items-start gap-2.5"
              >
                <CheckCircle2
                  className="w-5 h-5 text-auth-tertiary shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-auth-ink">¡Enlace enviado!</p>
                  <p className="text-sm text-auth-ink-muted leading-[21px]">
                    {ctrl.recoveryMessage} El enlace vence en 30 minutos.
                  </p>
                  <LocalEmailPreviewBox
                    delivery={ctrl.recoveryDelivery}
                    label="Abrir enlace de recuperación de contraseña"
                  />
                  <a
                    href={buildDirectWhatsAppUrl(
                      `Hola ${SITE_CONFIG.brandName}! Necesito ayuda para recuperar mi cuenta (${ctrl.recoveryEmail}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-auth-tertiary hover:underline mt-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>¿Urgente? Escribinos por WhatsApp</span>
                  </a>
                </div>
              </div>
            )}
          </form>

          <div className="rounded-2xl bg-auth-surface-low/70 border border-auth-outline-variant/50 p-4 flex items-start gap-2.5">
            <Info className="w-[18px] h-[18px] text-auth-primary shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm leading-[21px] text-auth-ink-muted text-pretty">
              ¿No ves el correo después de unos minutos? Revisá tu carpeta de spam o promociones.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-center gap-5 h-full font-auth-body">
        <header className="flex flex-col gap-2">
          <BrandPill />
          <h1 className="font-auth-headline text-[30px] lg:text-[32px] leading-[36px] lg:leading-[38px] tracking-[-0.25px] text-auth-ink text-balance">
            Iniciar sesión
          </h1>
          <p className="text-sm leading-[21px] text-auth-ink-muted text-pretty max-w-prose">
            Ingresá con tu email y contraseña para retomar tus proyectos y pedidos.
          </p>
        </header>

        {/* Social Login Button (Stitch Design) */}
        <button
          type="button"
          onClick={() => handleGoogleAuthClick('login')}
          tabIndex={isMobile ? undefined : loginTabIndex}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white border border-auth-outline-variant px-6 py-3 text-auth-ink shadow-sm transition-all duration-150 ease-out hover:bg-auth-surface-low hover:border-auth-primary/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary focus-visible:ring-offset-2 cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-[15px] font-semibold">Continuar con Google</span>
        </button>

        <div className="flex items-center gap-4" aria-hidden="true">
          <div className="h-px flex-1 bg-auth-outline-variant/70" />
          <span className="text-xs font-medium text-auth-ink-muted">o ingresá con tu email</span>
          <div className="h-px flex-1 bg-auth-outline-variant/70" />
        </div>

        <form onSubmit={ctrl.handleLoginSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={isMobile ? 'login-email-m' : 'login-email-d'}
              className="text-[13px] font-semibold text-auth-ink"
            >
              Email
            </label>
            <div className="flex items-center h-12 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors duration-150">
              <span className="pl-3.5 text-auth-ink-muted shrink-0" aria-hidden="true">
                <Mail className="w-[18px] h-[18px]" />
              </span>
              <input
                id={isMobile ? 'login-email-m' : 'login-email-d'}
                type="email"
                required
                value={ctrl.loginEmail}
                onChange={(e) => ctrl.setLoginEmail(e.target.value)}
                placeholder="vos@ejemplo.com"
                autoComplete="email"
                inputMode="email"
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
              />
            </div>
          </div>

          <PasswordField
            id={isMobile ? 'login-pass-m' : 'login-pass-d'}
            label="Contraseña"
            value={ctrl.loginPassword}
            onChange={ctrl.setLoginPassword}
            visible={ctrl.showLoginPassword}
            onToggleVisible={ctrl.toggleShowLoginPassword}
            autoComplete="current-password"
            capsLockOn={ctrl.capsLockOn}
            onKeyCheck={ctrl.handleCapsLockCheck}
            tabIndex={isMobile ? undefined : loginTabIndex}
            labelAction={
              <button
                type="button"
                onClick={ctrl.openRecovery}
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="text-xs font-medium text-auth-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary rounded-sm cursor-pointer"
              >
                ¿Olvidaste tu clave?
              </button>
            }
          />

          <label className="inline-flex items-center gap-2 text-sm text-auth-ink-muted cursor-pointer self-start py-0.5 select-none">
            <input
              type="checkbox"
              checked={ctrl.rememberMe}
              onChange={(e) => ctrl.setRememberMe(e.target.checked)}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="w-4 h-4 rounded-sm border-auth-outline accent-auth-primary text-auth-primary focus:ring-auth-primary/30"
            />
            <span>Recordar mi sesión</span>
          </label>

          {ctrl.loginError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error flex flex-col gap-2"
            >
              <span>{ctrl.loginError}</span>
              {ctrl.needsEmailVerification && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="flex flex-col items-start gap-1.5 rounded-xl bg-white border border-auth-outline-variant/70 p-3">
                    <span className="text-[11px] font-semibold text-auth-ink-muted">
                      Ingresá el código de 6 dígitos enviado a {ctrl.loginEmail}:
                    </span>
                    <Otp
                      length={6}
                      corner={13}
                      verifiedLabel="Verificado"
                      lockOnVerified
                      onVerify={async (code) => {
                        const res = await verifyEmailOtpAccount(ctrl.loginEmail, code);
                        if (!res.ok) {
                          notifyError('Código incorrecto', res.error);
                          return false;
                        }
                        notifySuccess(
                          '¡Correo verificado!',
                          'Ya podés presionar "Entrar a mi cuenta".',
                        );
                        return true;
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={ctrl.submitting}
                    onClick={() => ctrl.handleResendVerification(ctrl.loginEmail)}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-auth-primary text-white text-xs font-semibold hover:bg-auth-primary-hover transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reenviar código de verificación</span>
                  </button>
                </div>
              )}
              <LocalEmailPreviewBox
                delivery={ctrl.resendDelivery}
                label="Verificar mi correo ahora"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            tabIndex={isMobile ? undefined : loginTabIndex}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white shadow-md shadow-auth-primary/25 transition-all duration-150 ease-out hover:bg-auth-primary-hover hover:shadow-lg hover:shadow-auth-primary/30 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary focus-visible:ring-offset-2 cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Validando acceso...</span>
              </>
            ) : (
              <>
                <span>Entrar a mi cuenta</span>
                <ArrowRight className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  function renderRegisterSection(isMobile = false) {
    if (ctrl.regSuccessEmail) {
      return (
        <div className="flex flex-col justify-center gap-4 h-full font-auth-body">
          <BrandPill />
          <div className="w-12 h-12 rounded-2xl bg-success-container text-auth-tertiary flex items-center justify-center">
            <MailCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-auth-headline text-2xl sm:text-[30px] text-auth-ink leading-tight">
              ¡Confirmá tu correo electrónico!
            </h1>
            <p className="text-sm text-auth-ink-muted leading-relaxed">
              Enviamos un código de 6 dígitos a{' '}
              <strong className="text-auth-ink">{ctrl.regSuccessEmail}</strong>. Ingresalo abajo
              para activar tu cuenta:
            </p>
          </div>

          <div className="rounded-2xl bg-auth-surface-low/80 border border-auth-outline-variant/60 p-4 flex flex-col items-center gap-2.5">
            <span className="text-xs font-semibold text-auth-ink-muted">
              Validación de correo · 6 dígitos
            </span>
            <Otp
              length={6}
              corner={13}
              verifiedLabel="Verificado"
              lockOnVerified
              onVerify={async (code) => {
                const res = await verifyEmailOtpAccount(ctrl.regSuccessEmail, code);
                if (!res.ok) {
                  notifyError('Código incorrecto', res.error);
                  return false;
                }
                setInlineOtpVerified(true);
                notifySuccess(
                  '¡Correo verificado!',
                  'Tu cuenta quedó activa. Ya podés iniciar sesión.',
                );
                return true;
              }}
            />
          </div>

          <LocalEmailPreviewBox
            delivery={ctrl.regDelivery}
            label="O confirmar directamente con el enlace"
          />

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setInlineOtpVerified(false);
                ctrl.resetRegistrationSuccess();
              }}
              className="inline-flex items-center gap-2 rounded-full bg-auth-primary px-6 py-3 text-sm font-semibold text-white hover:bg-auth-primary-hover transition-colors cursor-pointer"
            >
              <span>{inlineOtpVerified ? 'Iniciar sesión ahora' : 'Ir a iniciar sesión'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {!inlineOtpVerified && (
              <button
                type="button"
                disabled={ctrl.submitting}
                onClick={() => ctrl.handleResendVerification(ctrl.regSuccessEmail)}
                className="inline-flex items-center gap-1.5 rounded-full border border-auth-outline-variant bg-white px-4 py-3 text-xs font-semibold text-auth-ink hover:bg-auth-surface-low transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reenviar código</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-center gap-4 h-full font-auth-body">
        <header className="flex flex-col gap-1">
          <BrandPill />
          <h1 className="font-auth-headline text-[30px] lg:text-[32px] leading-[36px] lg:leading-[38px] tracking-[-0.25px] text-auth-ink text-balance">
            Crear cuenta
          </h1>
          <p className="text-sm leading-[21px] text-auth-ink-muted text-pretty max-w-prose">
            Completá tus datos para empezar a diseñar y guardar tus ideas.
          </p>
        </header>

        {/* Social Sign Up Button (Stitch Design) */}
        <button
          type="button"
          onClick={() => handleGoogleAuthClick('register')}
          tabIndex={isMobile ? undefined : registerTabIndex}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white border border-auth-outline-variant px-6 py-2.5 text-auth-ink shadow-sm transition-all duration-150 ease-out hover:bg-auth-surface-low hover:border-auth-primary/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary focus-visible:ring-offset-2 cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-[15px] font-semibold">Registrarme con Google</span>
        </button>

        <div className="flex items-center gap-4" aria-hidden="true">
          <div className="h-px flex-1 bg-auth-outline-variant/70" />
          <span className="text-xs font-medium text-auth-ink-muted">o completá tus datos</span>
          <div className="h-px flex-1 bg-auth-outline-variant/70" />
        </div>

        <form onSubmit={ctrl.handleRegisterSubmit} noValidate className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={isMobile ? 'reg-name-m' : 'reg-name-d'}
              className="text-[13px] font-semibold text-auth-ink"
            >
              Nombre
            </label>
            <div className="flex items-center h-11 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors duration-150">
              <span className="pl-3.5 text-auth-ink-muted shrink-0" aria-hidden="true">
                <User className="w-[18px] h-[18px]" />
              </span>
              <input
                id={isMobile ? 'reg-name-m' : 'reg-name-d'}
                type="text"
                required
                value={ctrl.regName}
                onChange={(e) => ctrl.setRegName(e.target.value)}
                placeholder="Tu nombre"
                autoComplete="name"
                tabIndex={isMobile ? undefined : registerTabIndex}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={isMobile ? 'reg-email-m' : 'reg-email-d'}
                className="text-[13px] font-semibold text-auth-ink"
              >
                Email
              </label>
              <div className="flex items-center h-11 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors duration-150">
                <span className="pl-3 text-auth-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id={isMobile ? 'reg-email-m' : 'reg-email-d'}
                  type="email"
                  required
                  value={ctrl.regEmail}
                  onChange={(e) => ctrl.setRegEmail(e.target.value)}
                  placeholder="vos@ejemplo.com"
                  autoComplete="email"
                  inputMode="email"
                  tabIndex={isMobile ? undefined : registerTabIndex}
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={isMobile ? 'reg-wa-m' : 'reg-wa-d'}
                className="text-[13px] font-semibold text-auth-ink"
              >
                WhatsApp (opcional)
              </label>
              <div className="flex items-center h-11 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors duration-150">
                <span className="pl-3 text-auth-ink-muted shrink-0" aria-hidden="true">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  id={isMobile ? 'reg-wa-m' : 'reg-wa-d'}
                  type="tel"
                  value={ctrl.regWhatsapp}
                  onChange={(e) => ctrl.setRegWhatsapp(e.target.value)}
                  placeholder="+54 9 11 1234-5678"
                  autoComplete="tel"
                  inputMode="tel"
                  tabIndex={isMobile ? undefined : registerTabIndex}
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <PasswordField
            id={isMobile ? 'reg-pass-m' : 'reg-pass-d'}
            label="Contraseña"
            value={ctrl.regPassword}
            onChange={ctrl.setRegPassword}
            visible={ctrl.showRegPassword}
            onToggleVisible={ctrl.toggleShowRegPassword}
            placeholder="Mínimo 8 caracteres"
            autoComplete="new-password"
            capsLockOn={ctrl.capsLockOn}
            onKeyCheck={ctrl.handleCapsLockCheck}
            compact
            tabIndex={isMobile ? undefined : registerTabIndex}
            labelAction={
              <button
                type="button"
                onClick={ctrl.handleSuggestPassword}
                tabIndex={isMobile ? undefined : registerTabIndex}
                className={`inline-flex items-center justify-center gap-1 rounded-full px-3.5 py-1 text-xs font-medium transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary cursor-pointer ${
                  ctrl.generatedCopied
                    ? 'bg-success-container text-auth-tertiary'
                    : 'bg-auth-surface-container text-auth-primary hover:bg-auth-surface-variant'
                }`}
              >
                {ctrl.generatedCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>¡Copiada!</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sugerir segura</span>
                  </>
                )}
              </button>
            }
          />

          <PasswordField
            id={isMobile ? 'reg-confirm-m' : 'reg-confirm-d'}
            label="Repetir contraseña"
            value={ctrl.regConfirmPassword}
            onChange={ctrl.setRegConfirmPassword}
            visible={ctrl.showRegConfirmPassword}
            onToggleVisible={ctrl.toggleShowRegConfirmPassword}
            placeholder="Confirmá tu contraseña"
            autoComplete="new-password"
            hasError={ctrl.passwordsMismatch}
            compact
            tabIndex={isMobile ? undefined : registerTabIndex}
            statusHint={
              ctrl.passwordsMatch ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-auth-tertiary">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Las contraseñas coinciden</span>
                </span>
              ) : ctrl.passwordsMismatch ? (
                <span className="text-xs font-semibold text-error">
                  Las contraseñas no coinciden
                </span>
              ) : null
            }
          />

          <PasswordStrengthMeter
            strength={ctrl.passwordStrength}
            passwordLength={ctrl.regPassword.length}
          />

          {ctrl.regError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
            >
              {ctrl.regError}
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            tabIndex={isMobile ? undefined : registerTabIndex}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white shadow-md shadow-auth-primary/25 transition-all duration-150 ease-out hover:bg-auth-primary-hover hover:shadow-lg hover:shadow-auth-primary/30 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-auth-primary focus-visible:ring-offset-2 cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Creando cuenta...</span>
              </>
            ) : (
              <>
                <span>Crear cuenta gratis</span>
                <ArrowRight className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  const mobileCopy = AUTH_COPY[visualKey];

  return (
    <div className="min-h-screen bg-auth-surface-low text-auth-ink font-auth-body flex flex-col">
      {/* Subtle Top Return Bar */}
      <header className="w-full px-5 sm:px-8 lg:px-10 h-[68px] flex items-center justify-between border-b border-auth-outline-variant/60 bg-auth-surface/90 backdrop-blur-md">
        <a
          href="/"
          className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-auth-primary"
        >
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-cyan" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-magenta" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-yellow" />
          </span>
          <span className="font-auth-headline text-xl sm:text-2xl tracking-tight text-auth-ink">
            {SITE_CONFIG.brandName}
          </span>
        </a>

        <a
          href="/"
          className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full border border-auth-outline-variant bg-white text-xs sm:text-sm font-semibold text-auth-ink hover:bg-auth-surface-container transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-auth-primary" aria-hidden="true" />
          <span>Volver a la tienda</span>
        </a>
      </header>

      {/* Main Stitch Auth Stage */}
      <main className="flex-1 flex items-center justify-center p-4 md:p-8">
        {/* Desktop Sliding Split Card (lg+) */}
        <div className="hidden lg:block w-full max-w-5xl rounded-3xl bg-white border border-auth-outline-variant/60 shadow-2xl shadow-auth-ink/5 overflow-hidden relative">
          <div className="relative grid grid-cols-12 min-h-[690px]">
            {/* Left Slot: Login / Password Recovery Form */}
            <section
              aria-hidden={isRegister}
              className={`col-span-6 p-10 xl:p-12 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister
                  ? 'opacity-0 -translate-x-10 scale-[0.98] pointer-events-none invisible'
                  : 'opacity-100 translate-x-0 scale-100 visible'
              }`}
            >
              {renderLoginSection(false)}
            </section>

            {/* Right Slot: Registration Form */}
            <section
              aria-hidden={!isRegister}
              className={`col-span-6 p-10 xl:p-12 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister
                  ? 'opacity-100 translate-x-0 scale-100 visible'
                  : 'opacity-0 translate-x-10 scale-[0.98] pointer-events-none invisible'
              }`}
            >
              {renderRegisterSection(false)}
            </section>

            {/* Sliding Parallax Visual Curtain Panel */}
            <div
              className={`absolute top-0 left-0 w-1/2 h-full z-20 will-change-transform transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_0_32px_rgba(38,24,28,0.12)] ${
                isRegister ? 'translate-x-0' : 'translate-x-full'
              }`}
            >
              <AuthVisualPanel visualKey={visualKey} onAction={handleVisualAction} />
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Smooth Card (< lg) */}
        <div className="lg:hidden w-full max-w-md rounded-3xl bg-white border border-auth-outline-variant/60 shadow-2xl shadow-auth-ink/5 overflow-hidden">
          <div className="relative h-52 overflow-hidden bg-auth-ink">
            <img
              src={mobileCopy.image}
              alt={mobileCopy.imageAlt}
              fetchPriority="low"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-auth-ink/90 via-auth-ink/45 to-auth-ink/15 p-5 flex flex-col justify-between">
              <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-white/92 px-3 py-1 text-[11px] font-medium text-auth-ink shadow-sm">
                {mobileCopy.badgeIcon === 'award' ? (
                  <Award className="w-3.5 h-3.5 text-auth-primary" aria-hidden="true" />
                ) : mobileCopy.badgeIcon === 'lock' ? (
                  <LockKeyhole className="w-3.5 h-3.5 text-auth-primary" aria-hidden="true" />
                ) : (
                  <BadgeCheck className="w-3.5 h-3.5 text-auth-primary" aria-hidden="true" />
                )}
                <span>{mobileCopy.badgeLabel}</span>
              </div>
              <h2 className="font-auth-headline text-2xl text-white leading-tight">
                {mobileCopy.title}
              </h2>
            </div>
          </div>

          {/* Segmented Switcher for Mobile */}
          <div className="px-5 pt-5">
            <div className="relative grid grid-cols-2 p-1 rounded-full bg-auth-surface-container border border-auth-outline-variant/70">
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-xs transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isRegister ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => ctrl.switchMode('login')}
                className={`relative z-10 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  !isRegister ? 'text-auth-ink' : 'text-auth-ink-muted'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => ctrl.switchMode('register')}
                className={`relative z-10 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  isRegister ? 'text-auth-ink' : 'text-auth-ink-muted'
                }`}
              >
                Crear cuenta
              </button>
            </div>
          </div>

          <div className="overflow-hidden">
            <div
              className={`flex w-[200%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister ? '-translate-x-1/2' : 'translate-x-0'
              }`}
            >
              <div className="w-1/2 p-5 sm:p-6" aria-hidden={isRegister}>
                {renderLoginSection(true)}
              </div>
              <div className="w-1/2 p-5 sm:p-6" aria-hidden={!isRegister}>
                {renderRegisterSection(true)}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
