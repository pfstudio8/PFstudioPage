import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Mail,
  MailCheck,
  MessageCircle,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { buildDirectWhatsAppUrl } from '@shared/lib/whatsapp';
import EyeTracker from '@shared/ui/EyeTracker';
import { notifyError, notifyInfo, notifySuccess } from '@shared/ui/notifications';
import { verifyEmailOtpAccount } from '../controller/auth.controller';
import { useAuthFormController } from '../controller/useAuthFormController';
import { AUTH_COPY, type AuthVisualKey, type EmailDeliveryInfo } from '../model/auth.model';
import AuthVisualPanel from './AuthVisualPanel';
import { Otp } from './Otp';
import PasswordField from './PasswordField';
import PasswordStrengthMeter from './PasswordStrengthMeter';

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

function EmailDeliveryNotice({ delivery }: { delivery: EmailDeliveryInfo | null }) {
  if (!delivery || delivery.estado === 'enviado_smtp') return null;
  const message =
    delivery.errorDetalle ||
    'No pudimos enviar el correo en este momento. Intentá reenviar el código en unos segundos.';

  return (
    <div
      role="alert"
      className="mt-2 rounded-sm bg-red-50 border border-red-200 p-3.5 text-xs font-medium text-error leading-relaxed"
    >
      {message}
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
        <div className="flex flex-col justify-center gap-6 h-full">
          <header className="flex flex-col gap-2">
            <button
              type="button"
              onClick={ctrl.closeRecovery}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="self-start inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-ink transition-colors duration-150 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Volver a iniciar sesión</span>
            </button>
            <h1 className="font-display text-[28px] lg:text-[32px] leading-[1.1] font-bold tracking-[-0.025em] text-ink text-balance">
              Recuperá tu clave
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[44ch]">
              Dejanos tu correo y te mandamos un enlace seguro para crear una contraseña nueva en
              segundos.
            </p>
          </header>

          <form onSubmit={ctrl.handleRecoverySubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={isMobile ? 'rec-email-m' : 'rec-email-d'}
                className="text-[13px] font-medium text-ink"
              >
                Email
              </label>
              <div className="flex items-center h-11 rounded-xl border border-ink/[0.09] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id={isMobile ? 'rec-email-m' : 'rec-email-d'}
                  name="email"
                  type="email"
                  required
                  value={ctrl.recoveryEmail}
                  onChange={(e) => ctrl.setRecoveryEmail(e.target.value)}
                  placeholder="vos@ejemplo.com…"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  tabIndex={isMobile ? undefined : loginTabIndex}
                  className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
                />
              </div>
            </div>

            {ctrl.recoveryError && (
              <div
                role="alert"
                aria-live="polite"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-error"
              >
                {ctrl.recoveryError}
              </div>
            )}

            <button
              type="submit"
              disabled={ctrl.submitting}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-ink px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_10px_24px_-12px_rgba(14,16,20,0.42)] transition-[background-color,transform] duration-150 hover:bg-primary active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
            >
              {ctrl.submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Enviando enlace…</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Enviar enlace de recuperación</span>
                </>
              )}
            </button>

            {ctrl.recoverySent && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-sm bg-surface border border-outline-variant p-4 flex items-start gap-2.5"
              >
                <CheckCircle2
                  className="w-5 h-5 text-success shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink">Enlace enviado</p>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    {ctrl.recoveryMessage} El enlace vence en 30 minutos.
                  </p>
                  <EmailDeliveryNotice delivery={ctrl.recoveryDelivery} />
                  <a
                    href={buildDirectWhatsAppUrl(
                      `Hola ${SITE_CONFIG.brandName}, necesito ayuda para recuperar mi cuenta (${ctrl.recoveryEmail}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-primary underline underline-offset-4 mt-1 self-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>¿Urgente? Escribinos por WhatsApp</span>
                  </a>
                </div>
              </div>
            )}
          </form>

          <div className="rounded-sm bg-surface border border-outline-variant p-4 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-ink-muted text-pretty">
              ¿No ves el correo después de unos minutos? Revisá tu carpeta de spam o promociones.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-center gap-5 h-full">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-[30px] lg:text-[34px] leading-[1.08] font-bold tracking-[-0.028em] text-ink text-balance">
            ¡Hola de nuevo!
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[40ch]">
            Ingresá a tu cuenta para ver tus pedidos y seguir creando.
          </p>
        </header>

        <button
          type="button"
          onClick={() => handleGoogleAuthClick('login')}
          tabIndex={isMobile ? undefined : loginTabIndex}
          className="w-full inline-flex items-center justify-center gap-2.5 min-h-[46px] rounded-xl bg-surface-lowest border border-ink/[0.11] px-5 py-2.5 text-ink shadow-[0_2px_10px_-8px_rgba(14,16,20,0.2)] transition-[border-color,background-color,transform] duration-150 hover:border-ink/35 hover:bg-surface active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-sm font-semibold">Continuar con Google</span>
        </button>

        <div className="flex items-center gap-3.5" aria-hidden="true">
          <div className="h-px flex-1 bg-ink/[0.08]" />
          <span className="text-xs font-medium text-ink-muted">o con tu email</span>
          <div className="h-px flex-1 bg-ink/[0.08]" />
        </div>

        <form onSubmit={ctrl.handleLoginSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={isMobile ? 'login-email-m' : 'login-email-d'}
              className="text-[13px] font-medium text-ink"
            >
              Email
            </label>
            <div className="flex items-center h-11 rounded-xl border border-ink/[0.09] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <Mail className="w-4 h-4" />
              </span>
              <input
                id={isMobile ? 'login-email-m' : 'login-email-d'}
                name="email"
                type="email"
                required
                value={ctrl.loginEmail}
                onChange={(e) => ctrl.setLoginEmail(e.target.value)}
                placeholder="vos@ejemplo.com…"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
              />
            </div>
          </div>

          <PasswordField
            id={isMobile ? 'login-pass-m' : 'login-pass-d'}
            name="password"
            label="Contraseña"
            value={ctrl.loginPassword}
            onChange={ctrl.setLoginPassword}
            visible={ctrl.showLoginPassword}
            onToggleVisible={ctrl.toggleShowLoginPassword}
            autoComplete="current-password"
            capsLockOn={ctrl.capsLockOn}
            onKeyCheck={ctrl.handleCapsLockCheck}
            tabIndex={isMobile ? undefined : loginTabIndex}
          />

          <div className="flex items-center justify-between gap-3 pt-0.5">
            <label className="inline-flex items-center gap-2 text-[13px] text-ink-muted cursor-pointer select-none">
              <input
                name="rememberMe"
                type="checkbox"
                checked={ctrl.rememberMe}
                onChange={(e) => ctrl.setRememberMe(e.target.checked)}
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="w-4 h-4 rounded-xs border-outline accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              />
              <span>Recordar mi sesión</span>
            </label>

            <button
              type="button"
              onClick={ctrl.openRecovery}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="text-[12.5px] font-medium text-ink-muted hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
            >
              ¿Olvidaste tu clave?
            </button>
          </div>

          {ctrl.loginError && (
            <div
              role="alert"
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-sm bg-red-50 border border-red-200 text-xs font-medium text-error flex flex-col gap-2"
            >
              <span>{ctrl.loginError}</span>
              {ctrl.needsEmailVerification && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="flex flex-col items-start gap-1.5 rounded-sm bg-surface-lowest border border-outline-variant p-3">
                    <span className="text-xs font-medium text-ink-muted">
                      Ingresá el código de 6 dígitos enviado a {ctrl.loginEmail}:
                    </span>
                    <Otp
                      length={6}
                      corner={4}
                      verifiedLabel="Verificado"
                      lockOnVerified
                      onVerify={async (code) => {
                        const res = await verifyEmailOtpAccount(ctrl.loginEmail, code);
                        if (!res.ok) {
                          notifyError('Código incorrecto', res.error);
                          return false;
                        }
                        notifySuccess(
                          'Correo verificado',
                          'Ingresando a tu cuenta…',
                        );
                        ctrl.completeVerificationLogin(res.user);
                        return true;
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={ctrl.submitting}
                    onClick={() => ctrl.handleResendVerification(ctrl.loginEmail)}
                    className="self-start inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-ink text-on-primary text-xs font-semibold hover:bg-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reenviar código de verificación</span>
                  </button>
                </div>
              )}
              <EmailDeliveryNotice delivery={ctrl.resendDelivery} />
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            tabIndex={isMobile ? undefined : loginTabIndex}
            className="group w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-ink px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_12px_26px_-14px_rgba(14,16,20,0.5)] transition-[background-color,transform] duration-150 hover:bg-primary active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Ingresando…</span>
              </>
            ) : (
              <>
                <span>Entrar a mi cuenta</span>
                <ArrowRight
                  className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-[13px] text-ink-muted">
          ¿Todavía no tenés cuenta?{' '}
          <button
            type="button"
            onClick={() => ctrl.switchMode('register')}
            tabIndex={isMobile ? undefined : loginTabIndex}
            className="font-semibold text-ink hover:text-primary underline decoration-ink/25 underline-offset-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Creá una gratis
          </button>
        </p>
      </div>
    );
  }

  function renderRegisterSection(isMobile = false) {
    if (ctrl.regSuccessEmail) {
      return (
        <div className="flex flex-col justify-center gap-4 h-full">
          <div className="w-11 h-11 rounded-sm bg-success-container text-success flex items-center justify-center">
            <MailCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-[-0.03em] text-ink leading-tight text-balance">
              Confirmá tu correo electrónico
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed text-pretty">
              Enviamos un código de 6 dígitos a{' '}
              <strong className="text-ink">{ctrl.regSuccessEmail}</strong>. Ingresalo abajo para
              activar tu cuenta:
            </p>
          </div>

          <div className="rounded-sm bg-surface border border-outline-variant p-4 flex flex-col items-center gap-2.5">
            <span className="text-xs font-medium text-ink-muted">
              Código de verificación de 6 dígitos
            </span>
            <Otp
              length={6}
              corner={4}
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
                  'Correo verificado',
                  'Cuenta activada. Ingresando a la tienda…',
                );
                ctrl.completeVerificationLogin(res.user);
                return true;
              }}
            />
          </div>

          <EmailDeliveryNotice delivery={ctrl.regDelivery} />

          {inlineOtpVerified ? (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 text-sm font-medium text-success pt-1"
            >
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Ingresando a la página principal…</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={ctrl.submitting}
                onClick={() => ctrl.handleResendVerification(ctrl.regSuccessEmail)}
                className="inline-flex items-center gap-1.5 min-h-[44px] rounded-sm bg-ink px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reenviar código</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInlineOtpVerified(false);
                  ctrl.resetRegistrationSuccess();
                }}
                className="inline-flex items-center justify-center min-h-[44px] rounded-sm border border-outline-variant bg-surface-lowest px-4 py-2.5 text-xs font-semibold text-ink hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                Volver al inicio de sesión
              </button>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-center gap-4 h-full">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-[30px] lg:text-[32px] leading-[1.08] font-bold tracking-[-0.028em] text-ink text-balance">
            Creá tu cuenta
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[42ch]">
            Completá estos poquitos datos y empezá a personalizar tus piezas.
          </p>
        </header>

        <button
          type="button"
          onClick={() => handleGoogleAuthClick('register')}
          tabIndex={isMobile ? undefined : registerTabIndex}
          className="w-full inline-flex items-center justify-center gap-2.5 min-h-[44px] rounded-xl bg-surface-lowest border border-ink/[0.11] px-5 py-2 text-ink shadow-[0_2px_10px_-8px_rgba(14,16,20,0.2)] transition-[border-color,background-color,transform] duration-150 hover:border-ink/35 hover:bg-surface active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-sm font-semibold">Registrarme con Google</span>
        </button>

        <div className="flex items-center gap-3.5" aria-hidden="true">
          <div className="h-px flex-1 bg-ink/[0.08]" />
          <span className="text-xs font-medium text-ink-muted">o completá tus datos</span>
          <div className="h-px flex-1 bg-ink/[0.08]" />
        </div>

        <form onSubmit={ctrl.handleRegisterSubmit} noValidate className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={isMobile ? 'reg-name-m' : 'reg-name-d'}
              className="text-[13px] font-medium text-ink"
            >
              Nombre
            </label>
            <div className="flex items-center h-10 rounded-xl border border-ink/[0.09] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <User className="w-4 h-4" />
              </span>
              <input
                id={isMobile ? 'reg-name-m' : 'reg-name-d'}
                name="name"
                type="text"
                required
                value={ctrl.regName}
                onChange={(e) => ctrl.setRegName(e.target.value)}
                placeholder="Tu nombre y apellido…"
                autoComplete="name"
                tabIndex={isMobile ? undefined : registerTabIndex}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={isMobile ? 'reg-email-m' : 'reg-email-d'}
                className="text-[13px] font-medium text-ink"
              >
                Email
              </label>
              <div className="flex items-center h-10 rounded-xl border border-ink/[0.09] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id={isMobile ? 'reg-email-m' : 'reg-email-d'}
                  name="email"
                  type="email"
                  required
                  value={ctrl.regEmail}
                  onChange={(e) => ctrl.setRegEmail(e.target.value)}
                  placeholder="vos@ejemplo.com…"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  tabIndex={isMobile ? undefined : registerTabIndex}
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={isMobile ? 'reg-wa-m' : 'reg-wa-d'}
                className="text-[13px] font-medium text-ink"
              >
                WhatsApp (opcional)
              </label>
              <div className="flex items-center h-10 rounded-xl border border-ink/[0.09] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  id={isMobile ? 'reg-wa-m' : 'reg-wa-d'}
                  name="whatsapp"
                  type="tel"
                  value={ctrl.regWhatsapp}
                  onChange={(e) => ctrl.setRegWhatsapp(e.target.value)}
                  placeholder="+54 9 11 1234-5678…"
                  autoComplete="tel"
                  inputMode="tel"
                  tabIndex={isMobile ? undefined : registerTabIndex}
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
                />
              </div>
            </div>
          </div>

          <PasswordField
            id={isMobile ? 'reg-pass-m' : 'reg-pass-d'}
            name="password"
            label="Contraseña"
            value={ctrl.regPassword}
            onChange={ctrl.setRegPassword}
            visible={ctrl.showRegPassword}
            onToggleVisible={ctrl.toggleShowRegPassword}
            placeholder="Mínimo 8 caracteres…"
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
                className={`inline-flex items-center justify-center gap-1 rounded-xs px-2 py-0.5 text-xs font-semibold transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer ${
                  ctrl.generatedCopied
                    ? 'bg-success-container text-success'
                    : 'bg-surface-low text-ink hover:bg-surface-container'
                }`}
              >
                {ctrl.generatedCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiada</span>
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
            name="confirmPassword"
            label="Repetir contraseña"
            value={ctrl.regConfirmPassword}
            onChange={ctrl.setRegConfirmPassword}
            visible={ctrl.showRegConfirmPassword}
            onToggleVisible={ctrl.toggleShowRegConfirmPassword}
            placeholder="Confirmá tu contraseña…"
            autoComplete="new-password"
            hasError={ctrl.passwordsMismatch}
            compact
            tabIndex={isMobile ? undefined : registerTabIndex}
            statusHint={
              ctrl.passwordsMatch ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Las contraseñas coinciden</span>
                </span>
              ) : ctrl.passwordsMismatch ? (
                <span className="text-xs font-medium text-error">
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
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-sm bg-red-50 border border-red-200 text-xs font-medium text-error"
            >
              {ctrl.regError}
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            tabIndex={isMobile ? undefined : registerTabIndex}
            className="group w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-ink px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_12px_26px_-14px_rgba(14,16,20,0.5)] transition-[background-color,transform] duration-150 hover:bg-primary active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Creando cuenta…</span>
              </>
            ) : (
              <>
                <span>Crear mi cuenta gratis</span>
                <ArrowRight
                  className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-[13px] text-ink-muted">
          ¿Ya tenés cuenta?{' '}
          <button
            type="button"
            onClick={() => ctrl.switchMode('login')}
            tabIndex={isMobile ? undefined : registerTabIndex}
            className="font-semibold text-ink hover:text-primary underline decoration-ink/25 underline-offset-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Iniciar sesión
          </button>
        </p>
      </div>
    );
  }

  const mobileCopy = AUTH_COPY[visualKey];

  return (
    <div className="min-h-screen bg-surface-low text-ink flex flex-col">
      {/* Studio Top Return Bar */}
      <header className="w-full pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] h-16 flex items-center justify-between border-b border-ink/[0.07] bg-surface-lowest/90 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <a
          href="/"
          translate="no"
          className="inline-flex items-center gap-2 shrink-0 py-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
        >
          <span className="logo-test inline-flex items-center shrink-0">
            <EyeTracker
              size={28}
              shape="Cube"
              eyes="Slant"
              eyeScale={1.35}
              follow={75}
              bounce={35}
              within="body"
            />
          </span>
          <span className="font-display text-lg sm:text-[19px] font-bold tracking-[-0.03em] text-ink">
            {SITE_CONFIG.brandName}
          </span>
        </a>

        <a
          href="/"
          className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs sm:text-[13px] font-semibold text-ink hover:border-ink transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
          <span>Volver a la tienda</span>
        </a>
      </header>

      {/* Main Auth Stage */}
      <main
        id="contenido-principal"
        className="flex-1 flex items-center justify-center p-4 md:p-8 pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        {/* Desktop Sliding Split Sheet (lg+) */}
        <div className="hidden lg:block w-full max-w-[1040px] rounded-[28px] bg-surface-lowest border border-ink/[0.06] shadow-[0_28px_72px_-36px_rgba(14,16,20,0.24)] overflow-hidden relative">
          <div className="relative grid grid-cols-12 min-h-[650px]">
            {/* Left Slot: Login / Password Recovery Form */}
            <section
              aria-hidden={isRegister}
              className={`col-span-6 p-9 xl:p-11 transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister
                  ? 'opacity-0 -translate-x-8 scale-[0.98] pointer-events-none invisible'
                  : 'opacity-100 translate-x-0 scale-100 visible'
              }`}
            >
              {renderLoginSection(false)}
            </section>

            {/* Right Slot: Registration Form */}
            <section
              aria-hidden={!isRegister}
              className={`col-span-6 p-9 xl:p-11 transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister
                  ? 'opacity-100 translate-x-0 scale-100 visible'
                  : 'opacity-0 translate-x-8 scale-[0.98] pointer-events-none invisible'
              }`}
            >
              {renderRegisterSection(false)}
            </section>

            {/* Sliding Studio Visual Curtain Panel */}
            <div
              className={`absolute top-0 left-0 w-1/2 h-full z-20 will-change-transform transition-transform duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister ? 'translate-x-0' : 'translate-x-full'
              }`}
            >
              <AuthVisualPanel visualKey={visualKey} onAction={handleVisualAction} />
            </div>
          </div>
        </div>

        {/* Mobile & Tablet Sheet (< lg) */}
        <div className="lg:hidden w-full max-w-md rounded-3xl bg-surface-lowest border border-ink/[0.07] shadow-[0_18px_46px_-24px_rgba(14,16,20,0.2)] overflow-hidden">
          <div className="h-[3px] w-full cmyk-bar" aria-hidden="true" />
          <div className="p-4 pb-0 flex flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl bg-surface-container h-40">
              <img
                src={mobileCopy.image}
                width={1200}
                height={900}
                alt={mobileCopy.imageAlt}
                decoding="async"
                fetchPriority="low"
                className="w-full h-full object-cover block"
              />
            </div>
          </div>

          {/* Soft Pill Switcher for Mobile */}
          <div className="px-4 pt-4">
            <div
              role="tablist"
              aria-label="Modo de acceso"
              className="grid grid-cols-2 p-1 rounded-full bg-surface-low border border-outline-variant/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                onClick={() => ctrl.switchMode('login')}
                className={`py-2 rounded-full text-xs sm:text-sm font-semibold transition-[background-color,color,box-shadow] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  !isRegister
                    ? 'bg-surface-lowest text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                onClick={() => ctrl.switchMode('register')}
                className={`py-2 rounded-full text-xs sm:text-sm font-semibold transition-[background-color,color,box-shadow] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isRegister
                    ? 'bg-surface-lowest text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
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
