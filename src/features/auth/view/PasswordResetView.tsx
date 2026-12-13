import { useEffect, useState, type SubmitEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  LockKeyhole,
  Mail,
  Palette,
  Send,
  XCircle,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { ApiError, apiFetch } from '@shared/lib/api';
import { notifyError, notifySuccess } from '@shared/ui/notifications';
import { requestPasswordRecoveryAccount } from '../controller/auth.controller';
import { isValidEmail, type EmailDeliveryInfo } from '../model/auth.model';
import { evaluatePassword } from '../model/password.model';
import AuthVisualPanel from './AuthVisualPanel';
import PasswordField from './PasswordField';
import PasswordStrengthMeter from './PasswordStrengthMeter';

export default function PasswordResetView() {
  const [token, setToken] = useState('');
  const [tokenState, setTokenState] = useState<'request' | 'checking' | 'valid' | 'invalid' | 'done'>(
    'checking',
  );
  const [accountEmail, setAccountEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Request-recovery form state (when /recuperar-clave is visited without a ?token=)
  const [requestEmail, setRequestEmail] = useState('');
  const [requestSent, setRequestSent] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestDelivery, setRequestDelivery] = useState<EmailDeliveryInfo | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('token') || '';
    setToken(t);
    if (!t) {
      setTokenState('request');
      return;
    }

    apiFetch<{ valid: boolean; email: string }>(
      `/api/auth/reset-password?token=${encodeURIComponent(t)}`,
    )
      .then((res) => {
        setAccountEmail(res.email);
        setTokenState('valid');
      })
      .catch((err) => {
        setTokenState('invalid');
        setErrorMsg(
          err instanceof ApiError ? err.message : 'El enlace de recuperación no es válido.',
        );
      });
  }, []);

  const strength = evaluatePassword(password);
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

  async function handleRequestRecovery(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    if (!isValidEmail(requestEmail)) {
      const msg = 'Escribí un email válido para enviarte el enlace de recuperación.';
      setErrorMsg(msg);
      notifyError('Email inválido', msg);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    const res = await requestPasswordRecoveryAccount(requestEmail);
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      notifyError('No pudimos procesar la solicitud', res.error);
      return;
    }

    setRequestSent(true);
    setRequestMessage(res.message);
    setRequestDelivery(res.emailDelivery);
    notifySuccess('¡Enlace enviado!', res.message);
  }

  async function handleResetSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!strength.isValid) {
      const msg = 'La nueva contraseña debe cumplir todos los requisitos de seguridad.';
      setErrorMsg(msg);
      notifyError('Contraseña débil', msg);
      return;
    }
    if (password !== confirmPassword) {
      const msg = 'Las contraseñas no coinciden.';
      setErrorMsg(msg);
      notifyError('Verificá tu contraseña', msg);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        json: { token, password, confirmPassword },
      });
      setTokenState('done');
      notifySuccess('Contraseña actualizada', 'Ya podés iniciar sesión con tu nueva clave.');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'No pudimos restablecer tu contraseña.';
      setErrorMsg(msg);
      notifyError('Error al restablecer', msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-auth-surface-low text-auth-ink font-auth-body flex flex-col">
      <header className="w-full px-5 sm:px-8 lg:px-10 h-[68px] flex items-center justify-between border-b border-auth-outline-variant/60 bg-auth-surface/90 backdrop-blur-md">
        <a href="/" className="inline-flex items-center gap-2.5">
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-cyan" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-magenta" />
            <span className="w-2.5 h-2.5 rounded-full bg-cmyk-yellow" />
          </span>
          <span className="font-auth-headline text-xl sm:text-2xl text-auth-ink">
            {SITE_CONFIG.brandName}
          </span>
        </a>
        <a
          href="/acceso"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-auth-outline-variant bg-white text-xs sm:text-sm font-semibold text-auth-ink hover:bg-auth-surface-container transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-auth-primary" />
          <span>Volver al acceso</span>
        </a>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-5xl rounded-3xl bg-white border border-auth-outline-variant/60 shadow-2xl shadow-auth-ink/5 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Recovery / Reset Form */}
          <section className="lg:col-span-6 p-6 md:p-8 lg:p-12 flex flex-col justify-center gap-6">
            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-auth-surface-container px-4 py-1 text-auth-primary">
                <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium">{SITE_CONFIG.brandName}</span>
              </div>
              <a
                href="/acceso"
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-auth-ink-muted hover:text-auth-primary transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Volver</span>
              </a>
            </div>

            {tokenState === 'request' && (
              <>
                <header className="flex flex-col gap-2">
                  <h1 className="font-auth-headline text-[30px] lg:text-[32px] leading-[38px] tracking-[-0.25px] text-auth-ink text-balance">
                    Recuperar contraseña
                  </h1>
                  <p className="text-sm leading-[21px] text-auth-ink-muted text-pretty max-w-prose">
                    Ingresá el email asociado a tu cuenta y te enviamos un enlace seguro para crear
                    una clave nueva.
                  </p>
                </header>

                <form onSubmit={handleRequestRecovery} noValidate className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="standalone-reset-email" className="text-[13px] font-semibold text-auth-ink">
                      Email
                    </label>
                    <div className="flex items-center h-12 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors">
                      <span className="pl-3.5 text-auth-ink-muted shrink-0" aria-hidden="true">
                        <Mail className="w-[18px] h-[18px]" />
                      </span>
                      <input
                        id="standalone-reset-email"
                        type="email"
                        required
                        autoComplete="email"
                        inputMode="email"
                        value={requestEmail}
                        onChange={(e) => {
                          setRequestEmail(e.target.value);
                          setErrorMsg('');
                        }}
                        placeholder="vos@ejemplo.com"
                        className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white shadow-md shadow-auth-primary/25 transition-all hover:bg-auth-primary-hover active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Enviar enlace de recuperación</span>
                        <Send className="w-[18px] h-[18px]" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  {requestSent && (
                    <div
                      role="status"
                      className="rounded-2xl bg-auth-surface-low border border-auth-outline-variant/60 p-4 flex items-start gap-2.5"
                    >
                      <CheckCircle2 className="w-5 h-5 text-auth-tertiary shrink-0 mt-0.5" />
                      <div className="flex flex-col gap-1 min-w-0 flex-1">
                        <p className="text-[13px] font-semibold text-auth-ink">¡Enlace enviado!</p>
                        <p className="text-sm text-auth-ink-muted leading-[21px]">
                          {requestMessage} El enlace vence en 30 minutos.
                        </p>
                        {requestDelivery?.previewUrl && (
                          <a
                            href={requestDelivery.previewUrl}
                            className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-auth-primary hover:underline break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>Abrir enlace de recuperación (modo local)</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </form>

                <div className="rounded-2xl bg-auth-surface-low/70 border border-auth-outline-variant/50 p-4 flex items-start gap-2.5">
                  <Info className="w-[18px] h-[18px] text-auth-primary shrink-0 mt-0.5" />
                  <p className="text-sm text-auth-ink-muted leading-[21px] text-pretty">
                    ¿No ves el correo después de unos minutos? Revisá tu carpeta de spam o
                    promociones.
                  </p>
                </div>
              </>
            )}

            {tokenState === 'checking' && (
              <div className="py-12 text-center flex flex-col items-center gap-3">
                <Loader2 className="w-8 h-8 text-auth-primary animate-spin" />
                <p className="text-sm text-auth-ink-muted">Validando enlace de recuperación...</p>
              </div>
            )}

            {tokenState === 'invalid' && (
              <div className="py-4 flex flex-col items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-error flex items-center justify-center">
                  <XCircle className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-1">
                  <h1 className="font-auth-headline text-2xl text-auth-ink">
                    Enlace inválido o vencido
                  </h1>
                  <p className="text-sm text-auth-ink-muted">{errorMsg}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setTokenState('request');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-auth-primary-hover transition-colors cursor-pointer"
                >
                  <span>Solicitar nuevo enlace</span>
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}

            {tokenState === 'done' && (
              <div className="py-4 flex flex-col items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-success-container text-auth-tertiary flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-1">
                  <h1 className="font-auth-headline text-3xl text-auth-ink">
                    ¡Contraseña actualizada!
                  </h1>
                  <p className="text-sm text-auth-ink-muted leading-relaxed">
                    Tu clave se guardó cifrada correctamente y cerramos las sesiones previas por
                    seguridad.
                  </p>
                </div>
                <a
                  href="/acceso"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-auth-primary-hover transition-colors"
                >
                  <span>Iniciar sesión</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            )}

            {tokenState === 'valid' && (
              <>
                <header className="flex flex-col gap-1.5">
                  <div className="w-11 h-11 rounded-2xl bg-auth-surface-container text-auth-primary flex items-center justify-center mb-1">
                    <LockKeyhole className="w-5 h-5" />
                  </div>
                  <h1 className="font-auth-headline text-[30px] leading-tight text-auth-ink">
                    Elegí tu nueva contraseña
                  </h1>
                  <p className="text-sm text-auth-ink-muted">
                    Cuenta: <strong className="text-auth-ink">{accountEmail}</strong>
                  </p>
                </header>

                <form onSubmit={handleResetSubmit} noValidate className="flex flex-col gap-4">
                  <PasswordField
                    id="reset-pass"
                    label="Nueva contraseña"
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      setErrorMsg('');
                    }}
                    visible={showPassword}
                    onToggleVisible={() => setShowPassword((p) => !p)}
                    placeholder="Mínimo 8 caracteres"
                    autoComplete="new-password"
                  />

                  <PasswordField
                    id="reset-confirm"
                    label="Repetir nueva contraseña"
                    value={confirmPassword}
                    onChange={(v) => {
                      setConfirmPassword(v);
                      setErrorMsg('');
                    }}
                    visible={showConfirm}
                    onToggleVisible={() => setShowConfirm((p) => !p)}
                    placeholder="Confirmá tu nueva contraseña"
                    autoComplete="new-password"
                    hasError={mismatch}
                    statusHint={
                      mismatch ? (
                        <span className="text-xs font-semibold text-error">
                          Las contraseñas no coinciden
                        </span>
                      ) : confirmPassword.length > 0 ? (
                        <span className="text-xs font-semibold text-auth-tertiary">
                          Las contraseñas coinciden
                        </span>
                      ) : null
                    }
                  />

                  <PasswordStrengthMeter strength={strength} passwordLength={password.length} />

                  {errorMsg && (
                    <div
                      role="alert"
                      className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-error"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white shadow-md shadow-auth-primary/25 hover:bg-auth-primary-hover disabled:opacity-60 transition-all cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'Guardando...' : 'Guardar nueva contraseña'}</span>
                  </button>
                </form>
              </>
            )}
          </section>

          {/* Right Column: Soft Parallax Studio Backdrop */}
          <div className="lg:col-span-6">
            <AuthVisualPanel visualKey="recovery" onAction={() => {}} actionHref="/acceso" />
          </div>
        </div>
      </main>
    </div>
  );
}
