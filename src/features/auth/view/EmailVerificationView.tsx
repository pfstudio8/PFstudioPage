import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  Palette,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { SITE_CONFIG } from '@shared/config/site';
import { ApiError, apiFetch } from '@shared/lib/api';
import { notifyError, notifySuccess, queueFlashNotification } from '@shared/ui/notifications';
import { resendVerificationAccount, verifyEmailOtpAccount } from '../controller/auth.controller';
import {
  isValidEmail,
  mapServerUserToAuthUser,
  saveStoredSession,
  type EmailDeliveryInfo,
  type ServerUserPayload,
} from '../model/auth.model';
import { Otp } from './Otp';

export default function EmailVerificationView() {
  const [status, setStatus] = useState<'otp' | 'loading' | 'success' | 'error'>('otp');
  const [message, setMessage] = useState(
    'Ingresá el código de 6 dígitos que enviamos a tu correo electrónico.',
  );
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendDelivery, setResendDelivery] = useState<EmailDeliveryInfo | null>(null);
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (attemptedRef.current) return;
    attemptedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token') || '';
    const emailParam = params.get('email') || '';

    if (params.has('token')) {
      params.delete('token');
      const nextUrl =
        window.location.pathname +
        (params.toString() ? `?${params.toString()}` : '') +
        window.location.hash;
      window.history.replaceState({}, '', nextUrl);
    }

    if (emailParam && isValidEmail(emailParam)) {
      setEmail(emailParam);
    }

    if (!token) {
      setStatus('otp');
      return;
    }

    setStatus('loading');
    setMessage('Validando tu enlace de confirmación…');
    apiFetch<{ verified: boolean; email: string; nombre: string; user?: ServerUserPayload }>(
      '/api/auth/verify-email',
      {
        method: 'POST',
        json: { token },
      },
    )
      .then((res) => {
        setStatus('success');
        setEmail(res.email);
        setMessage(`¡Hola ${res.nombre}! Tu correo ${res.email} fue verificado. Ingresando…`);
        if (res.user) {
          const authUser = mapServerUserToAuthUser(res.user);
          saveStoredSession(authUser);
          queueFlashNotification({
            tone: 'success',
            title: `¡Bienvenido/a, ${authUser.name}!`,
            message: 'Correo verificado. Tu sesión ya está activa.',
          });
          window.setTimeout(() => {
            window.location.assign('/');
          }, 900);
        } else {
          notifySuccess('Correo verificado', 'Ya podés iniciar sesión con tu cuenta.');
        }
      })
      .catch((err) => {
        const msg =
          err instanceof ApiError ? err.message : 'No pudimos validar el enlace de verificación.';
        setStatus('error');
        setMessage(msg);
        notifyError('Error de verificación', msg);
      });
  }, []);

  async function handleVerifyOtp(code: string): Promise<boolean> {
    if (!isValidEmail(email)) {
      notifyError('Email requerido', 'Ingresá el email de tu cuenta antes de ingresar el código.');
      return false;
    }

    const res = await verifyEmailOtpAccount(email, code);
    if (!res.ok) {
      notifyError('Código incorrecto', res.error);
      return false;
    }

    setEmail(res.email);
    setMessage(`¡Hola ${res.nombre}! Tu correo ${res.email} fue verificado. Ingresando…`);
    if (res.user) {
      queueFlashNotification({
        tone: 'success',
        title: `¡Bienvenido/a, ${res.user.name}!`,
        message: 'Correo verificado. Tu sesión ya está activa.',
      });
      window.setTimeout(() => {
        window.location.assign('/');
      }, 900);
    } else {
      notifySuccess('¡Correo verificado!', 'Tu cuenta ya está activa para iniciar sesión.');
      window.setTimeout(() => {
        setStatus('success');
      }, 950);
    }
    return true;
  }

  async function handleResend() {
    if (!isValidEmail(email)) {
      notifyError('Email inválido', 'Escribí un email válido para reenviar el código.');
      return;
    }
    setResending(true);
    const res = await resendVerificationAccount(email);
    setResending(false);
    if (!res.ok) {
      notifyError('No pudimos reenviar el código', res.error);
      return;
    }
    setResendDelivery(res.emailDelivery);
    if (res.emailDelivery.estado === 'enviado_smtp') {
      notifySuccess('Nuevo código enviado', `Enviamos un código de 6 dígitos a ${email}.`);
    } else {
      notifyError(
        'No pudimos enviar el correo',
        res.emailDelivery.errorDetalle || 'Intentá reenviar el código en unos segundos.',
      );
    }
  }

  return (
    <div className="min-h-screen bg-auth-surface-low text-auth-ink font-auth-body flex flex-col">
      <header className="w-full px-5 sm:px-8 h-[68px] flex items-center justify-between border-b border-auth-outline-variant/60 bg-auth-surface/90 backdrop-blur-md">
        <a href="/" className="font-auth-headline text-xl text-auth-ink">
          {SITE_CONFIG.brandName}
        </a>
        <a
          href="/acceso"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-auth-outline-variant bg-white text-xs sm:text-sm font-semibold text-auth-ink hover:bg-auth-surface-container transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-auth-primary" />
          <span>Ir al acceso</span>
        </a>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-white border border-auth-outline-variant/70 shadow-2xl shadow-auth-ink/5 overflow-hidden">
          <div className="p-7 sm:p-8 text-center flex flex-col items-center gap-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-auth-surface-container px-3.5 py-1 text-auth-primary">
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="text-xs font-medium">{SITE_CONFIG.brandName}</span>
            </div>

            {status === 'otp' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <h1 className="font-auth-headline text-2xl sm:text-3xl text-auth-ink">
                    Validación de correo
                  </h1>
                  <p className="text-sm text-auth-ink-muted leading-relaxed">{message}</p>
                </div>

                <div className="w-full text-left flex flex-col gap-1">
                  <label htmlFor="verify-otp-email" className="text-[13px] font-semibold text-auth-ink">
                    Tu email
                  </label>
                  <div className="flex items-center h-11 rounded-xl border border-auth-outline-variant bg-auth-surface-low/60 focus-within:bg-white focus-within:border-auth-primary focus-within:ring-2 focus-within:ring-auth-primary/20 transition-colors">
                    <span className="pl-3.5 text-auth-ink-muted shrink-0" aria-hidden="true">
                      <Mail className="w-4 h-4" />
                    </span>
                    <input
                      id="verify-otp-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vos@ejemplo.com"
                      autoComplete="email"
                      inputMode="email"
                      spellCheck={false}
                      className="flex-1 min-w-0 h-full px-3 bg-transparent text-sm text-auth-ink placeholder:text-auth-ink-muted/70 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="py-2 w-full flex flex-col items-center gap-2">
                  <span className="text-xs font-semibold text-auth-ink-muted">
                    Código de 6 dígitos
                  </span>
                  <Otp
                    length={6}
                    corner={13}
                    verifiedLabel="Verificado"
                    lockOnVerified
                    onVerify={handleVerifyOtp}
                  />
                </div>

                {resendDelivery && resendDelivery.estado !== 'enviado_smtp' && (
                  <div
                    role="alert"
                    className="w-full rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-error leading-relaxed"
                  >
                    {resendDelivery.errorDetalle ||
                      'No pudimos enviar el correo en este momento. Intentá reenviar en unos segundos.'}
                  </div>
                )}

                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="inline-flex items-center gap-1.5 rounded-full border border-auth-outline-variant bg-white px-4 py-2.5 text-xs font-semibold text-auth-ink hover:bg-auth-surface-container transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                  <span>{resending ? 'Enviando…' : 'Reenviar código por correo'}</span>
                </button>
              </>
            )}

            {status === 'loading' && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-auth-surface-container text-auth-primary flex items-center justify-center">
                  <Loader2 className="w-7 h-7 animate-spin" />
                </div>
                <h1 className="font-auth-headline text-2xl sm:text-3xl text-auth-ink">
                  Verificando correo
                </h1>
                <p className="text-sm text-auth-ink-muted leading-relaxed">{message}</p>
              </>
            )}

            {status === 'success' && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-success-container text-auth-tertiary flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h1 className="font-auth-headline text-2xl sm:text-3xl text-auth-ink">
                  ¡Email confirmado!
                </h1>
                <p className="text-sm text-auth-ink-muted leading-relaxed">{message}</p>
                <a
                  href={`/acceso?verificado=1${email ? `&email=${encodeURIComponent(email)}` : ''}`}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3.5 text-[15px] font-semibold text-white hover:bg-auth-primary-hover transition-colors"
                >
                  <span>Iniciar sesión</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
              </>
            )}

            {status === 'error' && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-red-100 text-error flex items-center justify-center">
                  <XCircle className="w-7 h-7" />
                </div>
                <h1 className="font-auth-headline text-2xl sm:text-3xl text-auth-ink">
                  No pudimos verificar tu email
                </h1>
                <p className="text-sm text-auth-ink-muted leading-relaxed">{message}</p>
                <div className="w-full flex flex-col gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMessage('Ingresá tu email y el código de 6 dígitos enviado a tu correo.');
                      setStatus('otp');
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-auth-primary px-6 py-3 text-sm font-semibold text-white hover:bg-auth-primary-hover transition-colors cursor-pointer"
                  >
                    <span>Ingresar código de 6 dígitos</span>
                  </button>
                  <a
                    href="/acceso"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-auth-outline-variant bg-white px-6 py-3 text-sm font-semibold text-auth-ink hover:bg-auth-surface-container transition-colors"
                  >
                    <span>Volver a iniciar sesión</span>
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
