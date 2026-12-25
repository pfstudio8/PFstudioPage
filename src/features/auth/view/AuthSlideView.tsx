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
import { notifyError, notifySuccess } from '@shared/ui/notifications';
import { verifyEmailOtpAccount } from '../controller/auth.controller';
import { useAuthFormController } from '../controller/useAuthFormController';
import { type AuthVisualKey, type EmailDeliveryInfo } from '../model/auth.model';
import AuthVisualPanel from './AuthVisualPanel';
import { Otp } from './Otp';
import PasswordField from './PasswordField';
import PasswordStrengthMeter from './PasswordStrengthMeter';

function EmailDeliveryNotice({ delivery }: { delivery: EmailDeliveryInfo | null }) {
  if (!delivery || delivery.estado === 'enviado_smtp') return null;
  const message =
    delivery.errorDetalle ||
    'No pudimos enviar el correo en este momento. Intentá reenviar el código en unos segundos.';

  return (
    <div
      role="alert"
      className="mt-2 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs font-medium text-error leading-relaxed"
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

  const showModeTabs = !ctrl.isRecoveryOpen && !ctrl.regSuccessEmail;

  function renderRecoveryForm() {
    return (
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <button
            type="button"
            onClick={ctrl.closeRecovery}
            className="self-start inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-ink transition-colors duration-150 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver a iniciar sesión</span>
          </button>
          <h1 className="font-display text-[28px] sm:text-[32px] leading-[1.08] font-extrabold tracking-[-0.03em] text-ink text-balance">
            Recuperá tu clave
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[44ch]">
            Dejanos tu correo y te mandamos un enlace seguro para crear una contraseña nueva en
            segundos.
          </p>
        </header>

        <form onSubmit={ctrl.handleRecoverySubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rec-email" className="text-[13px] font-medium text-ink">
              Email
            </label>
            <div className="flex items-center h-11 rounded-xl border border-ink/[0.1] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <Mail className="w-4 h-4" />
              </span>
              <input
                id="rec-email"
                name="email"
                type="email"
                required
                value={ctrl.recoveryEmail}
                onChange={(e) => ctrl.setRecoveryEmail(e.target.value)}
                placeholder="vos@ejemplo.com…"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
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
            className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_12px_26px_-12px_rgba(14,16,20,0.45)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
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
              className="rounded-2xl bg-surface border border-outline-variant p-4 flex items-start gap-2.5"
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

        <div className="rounded-2xl bg-surface border border-outline-variant/80 p-4 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-ink-muted text-pretty">
            ¿No ves el correo después de unos minutos? Revisá tu carpeta de spam o promociones.
          </p>
        </div>
      </div>
    );
  }

  function renderLoginForm() {
    return (
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] sm:text-[32px] leading-[1.08] font-extrabold tracking-[-0.03em] text-ink text-balance">
            Iniciá sesión
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[40ch]">
            Accedé con tu correo para seguir tus pedidos, guardar preferencias o gestionar el taller.
          </p>
        </header>

        <form onSubmit={ctrl.handleLoginSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-email" className="text-[13px] font-medium text-ink">
              Email
            </label>
            <div className="flex items-center h-11 rounded-xl border border-ink/[0.1] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <Mail className="w-4 h-4" />
              </span>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                value={ctrl.loginEmail}
                onChange={(e) => ctrl.setLoginEmail(e.target.value)}
                placeholder="vos@ejemplo.com…"
                autoComplete="email"
                inputMode="email"
                spellCheck={false}
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
              />
            </div>
          </div>

          <PasswordField
            id="login-pass"
            name="password"
            label="Contraseña"
            value={ctrl.loginPassword}
            onChange={ctrl.setLoginPassword}
            visible={ctrl.showLoginPassword}
            onToggleVisible={ctrl.toggleShowLoginPassword}
            autoComplete="current-password"
            capsLockOn={ctrl.capsLockOn}
            onKeyCheck={ctrl.handleCapsLockCheck}
            labelAction={
              <button
                type="button"
                onClick={ctrl.openRecovery}
                className="text-xs font-semibold text-ink-muted hover:text-primary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                ¿Olvidaste tu clave?
              </button>
            }
          />

          <label className="inline-flex items-center gap-2.5 text-[13px] text-ink-muted cursor-pointer select-none self-start pt-0.5">
            <input
              name="rememberMe"
              type="checkbox"
              checked={ctrl.rememberMe}
              onChange={(e) => ctrl.setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded-xs border-outline accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            <span>Mantener sesión iniciada en este equipo</span>
          </label>

          {ctrl.loginError && (
            <div
              role="alert"
              aria-live="polite"
              className="px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-error flex flex-col gap-2.5"
            >
              <span>{ctrl.loginError}</span>
              {ctrl.needsEmailVerification && (
                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="flex flex-col items-start gap-2 rounded-xl bg-surface-lowest border border-outline-variant p-3.5">
                    <span className="text-xs font-medium text-ink-muted">
                      Ingresá el código de 6 dígitos enviado a {ctrl.loginEmail}:
                    </span>
                    <Otp
                      length={6}
                      corner={6}
                      verifiedLabel="Verificado"
                      lockOnVerified
                      onVerify={async (code) => {
                        const res = await verifyEmailOtpAccount(ctrl.loginEmail, code);
                        if (!res.ok) {
                          notifyError('Código incorrecto', res.error);
                          return false;
                        }
                        notifySuccess('Correo verificado', 'Ingresando a tu cuenta…');
                        ctrl.completeVerificationLogin(res.user);
                        return true;
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={ctrl.submitting}
                    onClick={() => ctrl.handleResendVerification(ctrl.loginEmail)}
                    className="self-start inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-ink text-on-primary text-xs font-semibold hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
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
            className="group w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_14px_28px_-14px_rgba(14,16,20,0.5)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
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
                  className="w-4 h-4 shrink-0 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5"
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
            className="font-semibold text-ink hover:text-primary underline decoration-ink/25 underline-offset-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Creá una gratis
          </button>
        </p>
      </div>
    );
  }

  function renderRegisterForm() {
    if (ctrl.regSuccessEmail) {
      return (
        <div className="flex flex-col gap-5">
          <div className="w-12 h-12 rounded-2xl bg-success-container text-success flex items-center justify-center">
            <MailCheck className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-[-0.03em] text-ink leading-tight text-balance">
              Confirmá tu correo electrónico
            </h1>
            <p className="text-sm text-ink-muted leading-relaxed text-pretty">
              Enviamos un código de 6 dígitos a{' '}
              <strong className="text-ink">{ctrl.regSuccessEmail}</strong>. Ingresalo abajo para
              activar tu cuenta:
            </p>
          </div>

          <div className="rounded-2xl bg-surface border border-outline-variant p-5 flex flex-col items-center gap-3">
            <span className="text-xs font-medium text-ink-muted">
              Código de verificación de 6 dígitos
            </span>
            <Otp
              length={6}
              corner={6}
              verifiedLabel="Verificado"
              lockOnVerified
              onVerify={async (code) => {
                const res = await verifyEmailOtpAccount(ctrl.regSuccessEmail, code);
                if (!res.ok) {
                  notifyError('Código incorrecto', res.error);
                  return false;
                }
                setInlineOtpVerified(true);
                notifySuccess('Correo verificado', 'Cuenta activada. Ingresando a la tienda…');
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
                className="inline-flex items-center gap-1.5 min-h-[44px] rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary active:scale-[0.97] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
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
                className="inline-flex items-center justify-center min-h-[44px] rounded-full border border-outline-variant bg-surface-lowest px-4 py-2.5 text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
              >
                Volver al inicio de sesión
              </button>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-5">
        <header className="flex flex-col gap-1.5">
          <h1 className="font-display text-[28px] sm:text-[32px] leading-[1.08] font-extrabold tracking-[-0.03em] text-ink text-balance">
            Creá tu cuenta
          </h1>
          <p className="text-sm leading-relaxed text-ink-muted text-pretty max-w-[42ch]">
            Registrate en menos de un minuto para seguir tus pedidos y guardar tus diseños.
          </p>
        </header>

        <form onSubmit={ctrl.handleRegisterSubmit} noValidate className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="reg-name" className="text-[13px] font-medium text-ink">
              Nombre completo
            </label>
            <div className="flex items-center h-11 rounded-xl border border-ink/[0.1] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
              <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                <User className="w-4 h-4" />
              </span>
              <input
                id="reg-name"
                name="name"
                type="text"
                required
                value={ctrl.regName}
                onChange={(e) => ctrl.setRegName(e.target.value)}
                placeholder="Tu nombre y apellido…"
                autoComplete="name"
                className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="reg-email" className="text-[13px] font-medium text-ink">
                Email
              </label>
              <div className="flex items-center h-11 rounded-xl border border-ink/[0.1] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Mail className="w-4 h-4" />
                </span>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  required
                  value={ctrl.regEmail}
                  onChange={(e) => ctrl.setRegEmail(e.target.value)}
                  placeholder="vos@ejemplo.com…"
                  autoComplete="email"
                  inputMode="email"
                  spellCheck={false}
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="reg-wa" className="text-[13px] font-medium text-ink">
                WhatsApp (opcional)
              </label>
              <div className="flex items-center h-11 rounded-xl border border-ink/[0.1] bg-surface hover:border-ink/25 focus-within:bg-surface-lowest focus-within:border-ink focus-within:ring-2 focus-within:ring-primary/15 transition-[border-color,background-color,box-shadow] duration-150">
                <span className="pl-3.5 text-ink-muted shrink-0" aria-hidden="true">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  id="reg-wa"
                  name="whatsapp"
                  type="tel"
                  value={ctrl.regWhatsapp}
                  onChange={(e) => ctrl.setRegWhatsapp(e.target.value)}
                  placeholder="+54 9 11 1234-5678…"
                  autoComplete="tel"
                  inputMode="tel"
                  className="flex-1 min-w-0 h-full px-2.5 bg-transparent text-sm text-ink placeholder:text-outline focus-visible:outline-none"
                />
              </div>
            </div>
          </div>

          <PasswordField
            id="reg-pass"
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
            labelAction={
              <button
                type="button"
                onClick={ctrl.handleSuggestPassword}
                className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer ${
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
            id="reg-confirm"
            name="confirmPassword"
            label="Repetir contraseña"
            value={ctrl.regConfirmPassword}
            onChange={ctrl.setRegConfirmPassword}
            visible={ctrl.showRegConfirmPassword}
            onToggleVisible={ctrl.toggleShowRegConfirmPassword}
            placeholder="Confirmá tu contraseña…"
            autoComplete="new-password"
            hasError={ctrl.passwordsMismatch}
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
              className="px-4 py-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-error"
            >
              {ctrl.regError}
            </div>
          )}

          <button
            type="submit"
            disabled={ctrl.submitting}
            className="group w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary shadow-[0_14px_28px_-14px_rgba(14,16,20,0.5)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-primary-hover active:scale-[0.97] disabled:opacity-60 disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink cursor-pointer"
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
                  className="w-4 h-4 shrink-0 transition-transform duration-180 ease-[var(--ease-out)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5"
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
            className="font-semibold text-ink hover:text-primary underline decoration-ink/25 underline-offset-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Iniciar sesión
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-lowest text-ink grid grid-cols-1 lg:grid-cols-12">
      {/* Left Press-Ink Editorial Visual Column (lg+) */}
      <div className="hidden lg:block lg:col-span-5 xl:col-span-5 min-h-screen sticky top-0 h-screen">
        <AuthVisualPanel visualKey={visualKey} onAction={handleVisualAction} />
      </div>

      {/* Right Pure-Paper Studio Form Surface */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col min-h-screen bg-surface-lowest">
        {/* Compact Mobile Top Bar (< lg only) */}
        <header className="lg:hidden sticky top-0 z-20 w-full bg-surface-lowest/94 backdrop-blur-md border-b border-outline-variant pt-[env(safe-area-inset-top)]">
          <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
            <a
              href="/"
              translate="no"
              className="inline-flex items-center gap-2 shrink-0 py-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
            >
              <span className="logo-test inline-flex items-center shrink-0">
                <EyeTracker
                  size={32}
                  shape="Cube"
                  eyes="Slant"
                  eyeScale={1.35}
                  follow={38}
                  bounce={35}
                  within="body"
                />
              </span>
              <span className="font-display text-[22px] font-extrabold tracking-[-0.045em] text-ink">
                {SITE_CONFIG.brandName}
              </span>
            </a>

            <a
              href="/"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-outline-variant bg-surface text-xs font-semibold text-ink hover:border-ink active:scale-[0.97] transition-[border-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>Tienda</span>
            </a>
          </div>
          <div className="h-[2.5px] w-full cmyk-bar" aria-hidden="true" />
        </header>

        {/* Centered Ergonomic Form Canvas */}
        <main
          id="contenido-principal"
          className="flex-1 flex flex-col items-center justify-center px-5 py-10 sm:px-8 lg:px-12 pb-[max(2.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="w-full max-w-[430px] flex flex-col gap-7">
            {showModeTabs && (
              <div
                role="tablist"
                aria-label="Modo de acceso"
                className="grid grid-cols-2 p-1 rounded-full bg-surface-low border border-outline-variant/85"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegister}
                  onClick={() => ctrl.switchMode('login')}
                  className={`py-2.5 rounded-full text-xs sm:text-[13px] font-semibold active:scale-[0.98] transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    !isRegister
                      ? 'bg-surface-lowest text-primary shadow-[0_2px_8px_-2px_rgba(14,16,20,0.12)]'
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
                  className={`py-2.5 rounded-full text-xs sm:text-[13px] font-semibold active:scale-[0.98] transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-out)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    isRegister
                      ? 'bg-surface-lowest text-primary shadow-[0_2px_8px_-2px_rgba(14,16,20,0.12)]'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>
            )}

            <div key={visualKey} className="pf-item-enter">
              {ctrl.isRecoveryOpen
                ? renderRecoveryForm()
                : isRegister
                  ? renderRegisterForm()
                  : renderLoginForm()}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
