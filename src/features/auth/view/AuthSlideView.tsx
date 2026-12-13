import { useState } from 'react';
import {
  ArrowLeft,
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
    <div className="mt-2 rounded-xl bg-surface-lowest border border-outline-variant p-3.5 flex flex-col gap-1.5">
      <p className="text-xs font-bold text-primary">Modo local (sin SMTP configurado)</p>
      {delivery.previewCode && (
        <p className="text-xs text-ink-muted leading-relaxed">
          Código de 6 dígitos generado:{' '}
          <strong className="font-mono-tech text-sm tracking-[0.2em] text-on-primary-container bg-primary-container px-2 py-0.5 rounded-md tabular-nums">
            {delivery.previewCode}
          </strong>
        </p>
      )}
      {delivery.previewUrl && (
        <a
          href={delivery.previewUrl}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline break-all rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
        <div className="flex flex-col justify-center gap-6 h-full">
          <header className="flex flex-col gap-2">
            <button
              type="button"
              onClick={ctrl.closeRecovery}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="self-start inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-muted hover:text-ink transition-colors duration-150 rounded-md py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Volver a iniciar sesión</span>
            </button>
            <h1 className="font-display text-[28px] lg:text-[32px] leading-tight font-extrabold tracking-[-0.025em] text-ink text-balance">
              Recuperar contraseña
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[46ch]">
              Ingresá el email asociado a tu cuenta y te enviamos un enlace seguro para crear una
              clave nueva.
            </p>
          </header>

          <form onSubmit={ctrl.handleRecoverySubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={isMobile ? 'rec-email-m' : 'rec-email-d'}
                className="text-[13px] font-semibold text-ink"
              >
                Email
              </label>
              <div className="flex items-center h-12 rounded-xl border border-outline-variant bg-surface hover:border-outline focus-within:bg-surface-lowest focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-[18px] h-[18px]" />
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
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
              >
                {ctrl.recoveryError}
              </div>
            )}

            <button
              type="submit"
              disabled={ctrl.submitting}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-[15px] font-bold text-on-primary transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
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
                className="rounded-xl bg-surface border border-outline-variant p-4 flex items-start gap-2.5"
              >
                <CheckCircle2
                  className="w-5 h-5 text-success shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <p className="text-[13px] font-bold text-ink">Enlace enviado</p>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    {ctrl.recoveryMessage} El enlace vence en 30 minutos.
                  </p>
                  <LocalEmailPreviewBox
                    delivery={ctrl.recoveryDelivery}
                    label="Abrir enlace de recuperación de contraseña"
                  />
                  <a
                    href={buildDirectWhatsAppUrl(
                      `Hola ${SITE_CONFIG.brandName}, necesito ayuda para recuperar mi cuenta (${ctrl.recoveryEmail}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-success hover:underline mt-1 self-start rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>¿Urgente? Escribinos por WhatsApp</span>
                  </a>
                </div>
              </div>
            )}
          </form>

          <div className="rounded-xl bg-surface border border-outline-variant/80 p-4 flex items-start gap-2.5">
            <Info className="w-[18px] h-[18px] text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-ink-muted text-pretty">
              ¿No ves el correo después de unos minutos? Revisá tu carpeta de spam o promociones.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col justify-center gap-5 h-full">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] lg:text-[34px] leading-tight font-extrabold tracking-[-0.025em] text-ink text-balance">
            Iniciar sesión
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[46ch]">
            Ingresá con tu email y contraseña para retomar tus pedidos y diseños.
          </p>
        </header>

        <button
          type="button"
          onClick={() => handleGoogleAuthClick('login')}
          tabIndex={isMobile ? undefined : loginTabIndex}
          className="w-full inline-flex items-center justify-center gap-2.5 min-h-[46px] rounded-full bg-surface-lowest border border-outline-variant px-6 py-2.5 text-ink transition-colors duration-150 hover:bg-surface hover:border-outline active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-sm font-bold">Continuar con Google</span>
        </button>

        <div className="flex items-center gap-4" aria-hidden="true">
          <div className="h-px flex-1 bg-outline-variant/80" />
          <span className="text-xs font-medium text-ink-muted">o con tu email</span>
          <div className="h-px flex-1 bg-outline-variant/80" />
        </div>

        <form onSubmit={ctrl.handleLoginSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={isMobile ? 'login-email-m' : 'login-email-d'}
              className="text-[13px] font-semibold text-ink"
            >
              Email
            </label>
            <div className="flex items-center h-12 rounded-xl border border-outline-variant bg-surface hover:border-outline focus-within:bg-surface-lowest focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <Mail className="w-[18px] h-[18px]" />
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
            labelAction={
              <button
                type="button"
                onClick={ctrl.openRecovery}
                tabIndex={isMobile ? undefined : loginTabIndex}
                className="text-xs font-semibold text-primary hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
              >
                ¿Olvidaste tu clave?
              </button>
            }
          />

          <label className="inline-flex items-center gap-2 text-sm text-ink-muted cursor-pointer self-start py-0.5 select-none">
            <input
              name="rememberMe"
              type="checkbox"
              checked={ctrl.rememberMe}
              onChange={(e) => ctrl.setRememberMe(e.target.checked)}
              tabIndex={isMobile ? undefined : loginTabIndex}
              className="w-4 h-4 rounded-sm border-outline accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
            <span>Recordar mi sesión</span>
          </label>

          {ctrl.loginError && (
            <div
              role="alert"
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error flex flex-col gap-2"
            >
              <span>{ctrl.loginError}</span>
              {ctrl.needsEmailVerification && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="flex flex-col items-start gap-1.5 rounded-xl bg-surface-lowest border border-outline-variant p-3">
                    <span className="text-xs font-semibold text-ink-muted">
                      Ingresá el código de 6 dígitos enviado a {ctrl.loginEmail}:
                    </span>
                    <Otp
                      length={6}
                      corner={12}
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
                          'Ya podés presionar “Entrar a mi cuenta”.',
                        );
                        return true;
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={ctrl.submitting}
                    onClick={() => ctrl.handleResendVerification(ctrl.loginEmail)}
                    className="self-start inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary text-on-primary text-xs font-bold hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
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
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-[15px] font-bold text-on-primary transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Validando acceso…</span>
              </>
            ) : (
              <span>Entrar a mi cuenta</span>
            )}
          </button>
        </form>
      </div>
    );
  }

  function renderRegisterSection(isMobile = false) {
    if (ctrl.regSuccessEmail) {
      return (
        <div className="flex flex-col justify-center gap-4 h-full">
          <div className="w-12 h-12 rounded-xl bg-success-container text-success flex items-center justify-center">
            <MailCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-2xl sm:text-[30px] font-extrabold tracking-[-0.025em] text-ink leading-tight text-balance">
              Confirmá tu correo electrónico
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed text-pretty">
              Enviamos un código de 6 dígitos a{' '}
              <strong className="text-ink">{ctrl.regSuccessEmail}</strong>. Ingresalo abajo para
              activar tu cuenta:
            </p>
          </div>

          <div className="rounded-xl bg-surface border border-outline-variant p-4 flex flex-col items-center gap-2.5">
            <span className="text-xs font-semibold text-ink-muted">
              Código de verificación de 6 dígitos
            </span>
            <Otp
              length={6}
              corner={12}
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
              className="inline-flex items-center justify-center min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-hover transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
            >
              {inlineOtpVerified ? 'Iniciar sesión ahora' : 'Ir a iniciar sesión'}
            </button>
            {!inlineOtpVerified && (
              <button
                type="button"
                disabled={ctrl.submitting}
                onClick={() => ctrl.handleResendVerification(ctrl.regSuccessEmail)}
                className="inline-flex items-center gap-1.5 min-h-[44px] rounded-full border border-outline-variant bg-surface-lowest px-4 py-2.5 text-xs font-bold text-ink hover:bg-surface transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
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
      <div className="flex flex-col justify-center gap-4 h-full">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-[28px] lg:text-[34px] leading-tight font-extrabold tracking-[-0.025em] text-ink text-balance">
            Crear cuenta
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[46ch]">
            Completá tus datos para guardar tus diseños y seguir tus pedidos.
          </p>
        </header>

        <button
          type="button"
          onClick={() => handleGoogleAuthClick('register')}
          tabIndex={isMobile ? undefined : registerTabIndex}
          className="w-full inline-flex items-center justify-center gap-2.5 min-h-[44px] rounded-full bg-surface-lowest border border-outline-variant px-6 py-2.5 text-ink transition-colors duration-150 hover:bg-surface hover:border-outline active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
        >
          <GoogleIcon />
          <span className="text-sm font-bold">Registrarme con Google</span>
        </button>

        <div className="flex items-center gap-4" aria-hidden="true">
          <div className="h-px flex-1 bg-outline-variant/80" />
          <span className="text-xs font-medium text-ink-muted">o completá tus datos</span>
          <div className="h-px flex-1 bg-outline-variant/80" />
        </div>

        <form onSubmit={ctrl.handleRegisterSubmit} noValidate className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={isMobile ? 'reg-name-m' : 'reg-name-d'}
              className="text-[13px] font-semibold text-ink"
            >
              Nombre
            </label>
            <div className="flex items-center h-11 rounded-xl border border-outline-variant bg-surface hover:border-outline focus-within:bg-surface-lowest focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <User className="w-[18px] h-[18px]" />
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
                className="text-[13px] font-semibold text-ink"
              >
                Email
              </label>
              <div className="flex items-center h-11 rounded-xl border border-outline-variant bg-surface hover:border-outline focus-within:bg-surface-lowest focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-150">
                <span className="pl-3 text-ink-muted shrink-0" aria-hidden="true">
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
                className="text-[13px] font-semibold text-ink"
              >
                WhatsApp (opcional)
              </label>
              <div className="flex items-center h-11 rounded-xl border border-outline-variant bg-surface hover:border-outline focus-within:bg-surface-lowest focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-150">
                <span className="pl-3 text-ink-muted shrink-0" aria-hidden="true">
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
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer ${
                  ctrl.generatedCopied
                    ? 'bg-success-container text-success'
                    : 'bg-primary-container text-on-primary-container hover:bg-primary-container/80'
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
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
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
              aria-live="polite"
              className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
            >
              {ctrl.regError}
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            tabIndex={isMobile ? undefined : registerTabIndex}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-[15px] font-bold text-on-primary transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
          >
            {ctrl.submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Creando cuenta…</span>
              </>
            ) : (
              <span>Crear cuenta gratis</span>
            )}
          </button>
        </form>
      </div>
    );
  }

  const mobileCopy = AUTH_COPY[visualKey];

  return (
    <div className="min-h-screen bg-surface text-ink flex flex-col">
      {/* Studio Top Return Bar */}
      <header className="w-full px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between border-b border-outline-variant/85 bg-surface/92 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <a
          href="/"
          translate="no"
          className="inline-flex items-center gap-2.5 rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-cyan" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-magenta" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-yellow" />
          </span>
          <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-ink">
            {SITE_CONFIG.brandName}
          </span>
        </a>

        <a
          href="/"
          className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full border border-outline-variant bg-surface-lowest text-xs sm:text-sm font-bold text-ink hover:bg-surface-container transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="w-4 h-4 text-primary" aria-hidden="true" />
          <span>Volver a la tienda</span>
        </a>
      </header>

      {/* Main Auth Stage */}
      <main
        id="contenido-principal"
        className="flex-1 flex items-center justify-center p-4 md:p-8 pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        {/* Desktop Sliding Split Sheet (lg+) */}
        <div className="hidden lg:block w-full max-w-5xl rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden relative">
          <div className="relative grid grid-cols-12 min-h-[680px]">
            {/* Left Slot: Login / Password Recovery Form */}
            <section
              aria-hidden={isRegister}
              className={`col-span-6 p-10 xl:p-12 transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
              className={`col-span-6 p-10 xl:p-12 transition-[opacity,transform] duration-600 ease-[cubic-bezier(0.22,1,0.36,1)] ${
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

        {/* Mobile & Tablet Card (< lg) */}
        <div className="lg:hidden w-full max-w-md rounded-2xl bg-surface-lowest border border-outline-variant overflow-hidden">
          <div className="h-1.5 w-full cmyk-bar" aria-hidden="true" />
          <div className="p-5 pb-0 flex flex-col gap-3">
            <div className="inline-flex items-center gap-1.5 self-start rounded-md bg-surface border border-outline-variant px-2.5 py-1 text-xs font-bold text-ink">
              {mobileCopy.badgeIcon === 'award' ? (
                <Award className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              ) : mobileCopy.badgeIcon === 'lock' ? (
                <LockKeyhole className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              ) : (
                <BadgeCheck className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              )}
              <span>{mobileCopy.badgeLabel}</span>
            </div>

            <div className="overflow-hidden rounded-xl border border-outline-variant/80 bg-surface-low h-36">
              <img
                src={mobileCopy.image}
                width={1200}
                height={896}
                alt={mobileCopy.imageAlt}
                decoding="async"
                fetchPriority="low"
                className="w-full h-full object-cover block"
              />
            </div>
          </div>

          {/* Segmented Switcher for Mobile */}
          <div className="px-5 pt-4">
            <div
              role="tablist"
              aria-label="Modo de acceso"
              className="relative grid grid-cols-2 p-1 rounded-xl bg-surface-container border border-outline-variant"
            >
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-surface-lowest shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isRegister ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                role="tab"
                aria-selected={!isRegister}
                onClick={() => ctrl.switchMode('login')}
                className={`relative z-10 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  !isRegister ? 'text-ink' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isRegister}
                onClick={() => ctrl.switchMode('register')}
                className={`relative z-10 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isRegister ? 'text-ink' : 'text-ink-muted hover:text-ink'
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
