import { useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import {
  notifyError,
  notifyInfo,
  notifySuccess,
  notifyWarning,
  queueFlashNotification,
} from '@shared/ui/notifications';
import {
  isValidEmail,
  validateLoginInput,
  validateRegisterInput,
  type AuthMode,
  type AuthUser,
  type EmailDeliveryInfo,
} from '../model/auth.model';
import { isValidPhoneFormat } from '@shared/lib/validation';
import { evaluatePassword, generateSecurePassword } from '../model/password.model';
import {
  requestPasswordRecoveryAccount,
  resendVerificationAccount,
  useAuthSession,
} from './auth.controller';

export function sanitizeSameOriginRedirect(raw: string | null): string {
  if (!raw || typeof window === 'undefined') return '';
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return '';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '';
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin !== window.location.origin) return '';
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return '';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '';
  }
}

export function useAuthFormController() {
  const {
    user,
    hydrated,
    verifiedWithServer,
    transition,
    loginAccount,
    registerAccount,
  } = useAuthSession();

  const [mode, setMode] = useState<AuthMode>('login');
  const [nextPath, setNextPath] = useState<string>('');
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoverySent, setRecoverySent] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryDelivery, setRecoveryDelivery] = useState<EmailDeliveryInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [requiresAdminOtp, setRequiresAdminOtp] = useState(false);
  const [adminOtp, setAdminOtp] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [resendDelivery, setResendDelivery] = useState<EmailDeliveryInfo | null>(null);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regWhatsapp, setRegWhatsapp] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirmPassword, setShowRegConfirmPassword] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccessEmail, setRegSuccessEmail] = useState('');
  const [regDelivery, setRegDelivery] = useState<EmailDeliveryInfo | null>(null);
  const [generatedCopied, setGeneratedCopied] = useState(false);

  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
  }, []);

  const [capsLockOn, setCapsLockOn] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const modo = params.get('modo');
    const next = params.get('next');
    const motivo = params.get('motivo');
    const verificado = params.get('verificado');
    const prefillEmail = params.get('email');

    const safeNext = sanitizeSameOriginRedirect(next);
    if (safeNext) {
      setNextPath(safeNext);
    }
    if (prefillEmail && isValidEmail(prefillEmail)) {
      setLoginEmail(prefillEmail);
    }
    if (modo === 'registro') {
      setMode('register');
    } else if (modo === 'recuperar') {
      setMode('login');
      setIsRecoveryOpen(true);
    }
    if (motivo === 'sesion_requerida') {
      notifyWarning(
        'Sesión requerida',
        'Iniciá sesión con tu cuenta para acceder a esa sección del sistema.',
      );
    }
    if (verificado === '1') {
      notifySuccess(
        'Correo verificado',
        'Tu cuenta ya está activa. Ingresá con tu email y contraseña.',
      );
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hydrated && verifiedWithServer && user && !transition) {
      const target = nextPath || '/';
      window.location.replace(target);
    }
  }, [hydrated, verifiedWithServer, user, transition, nextPath]);

  const passwordStrength = evaluatePassword(regPassword);
  const passwordsMatch = regConfirmPassword.length > 0 && regPassword === regConfirmPassword;
  const passwordsMismatch = regConfirmPassword.length > 0 && regPassword !== regConfirmPassword;

  function syncAuthUrl(nextMode: AuthMode, recoveryOpen = false) {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (recoveryOpen) {
      url.searchParams.set('modo', 'recuperar');
    } else if (nextMode === 'register') {
      url.searchParams.set('modo', 'registro');
    } else {
      url.searchParams.delete('modo');
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }

  function switchMode(nextMode: AuthMode) {
    if (submitting) return;
    setShowLoginPassword(false);
    setShowRegPassword(false);
    setShowRegConfirmPassword(false);
    setCapsLockOn(false);
    setMode(nextMode);
    setIsRecoveryOpen(false);
    setRecoverySent(false);
    setRecoveryError('');
    setRecoveryDelivery(null);
    setLoginError('');
    setNeedsEmailVerification(false);
    setResendDelivery(null);
    setRegError('');
    syncAuthUrl(nextMode, false);
  }

  function openRecovery() {
    setShowLoginPassword(false);
    setIsRecoveryOpen(true);
    setRecoveryEmail(loginEmail);
    setRecoveryError('');
    setRecoverySent(false);
    setRecoveryDelivery(null);
    syncAuthUrl('login', true);
  }

  function closeRecovery() {
    setIsRecoveryOpen(false);
    setRecoveryError('');
    setRecoverySent(false);
    setRecoveryDelivery(null);
    syncAuthUrl('login', false);
  }

  function handleCapsLockCheck(e: KeyboardEvent<HTMLInputElement>) {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  }

  async function handleSuggestPassword() {
    const suggested = generateSecurePassword(14);
    setRegPassword(suggested);
    setRegConfirmPassword(suggested);
    setShowRegPassword(true);
    setShowRegConfirmPassword(true);
    setRegError('');

    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    setGeneratedCopied(false);
    try {
      await navigator.clipboard.writeText(suggested);
      setGeneratedCopied(true);
      notifyInfo('Contraseña generada', 'La copiamos al portapapeles. Guardala en un lugar seguro.');
      copiedTimer.current = setTimeout(() => setGeneratedCopied(false), 2400);
    } catch {
      notifyInfo('Contraseña generada', 'El navegador no permitió copiarla. Guardala antes de continuar.');
    }
  }

  function redirectAfterLogin() {
    if (typeof window !== 'undefined') {
      const target = nextPath || '/';
      window.location.assign(target);
    }
  }

  function completeVerificationLogin(authUser: AuthUser | null) {
    if (authUser) {
      queueFlashNotification({
        tone: 'success',
        title: `¡Bienvenido/a, ${authUser.name}!`,
        message: 'Correo verificado. Tu sesión ya está activa.',
      });
    }
    if (typeof window !== 'undefined') {
      const target = nextPath || '/';
      window.setTimeout(() => {
        window.location.assign(target);
      }, 900);
    }
  }

  function focusAuthField(baseId: string) {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.getElementById(baseId)?.focus();
  }

  async function handleLoginSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const validationError = validateLoginInput(loginEmail, loginPassword);
    if (validationError) {
      setLoginError(validationError);
      if (!loginEmail.trim() || !isValidEmail(loginEmail)) {
        focusAuthField('login-email');
      } else {
        focusAuthField('login-pass');
      }
      return;
    }

    setSubmitting(true);
    setNeedsEmailVerification(false);
    setResendDelivery(null);
    const result = await loginAccount(loginEmail, loginPassword, rememberMe, redirectAfterLogin, requiresAdminOtp ? adminOtp : undefined);
    setSubmitting(false);

    if (!result.ok) {
      setLoginError(result.error);
      if (result.code === 'MFA_REQUIRED' || result.code === 'MFA_INVALID') {
        setRequiresAdminOtp(true);
        setAdminOtp('');
        return;
      }
      if (result.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsEmailVerification(true);
      }
      notifyError('No pudimos iniciar sesión', result.error);
      return;
    }

    setLoginError('');
    setRequiresAdminOtp(false);
    setAdminOtp('');
    const isAdmin = result.user.perfil.codigo === 'admin';
    notifySuccess(
      `¡Bienvenido/a, ${result.user.name}!`,
      isAdmin ? 'Sesión iniciada como Administrador.' : 'Tu sesión ya está activa.',
    );
    queueFlashNotification({
      tone: 'success',
      title: `¡Bienvenido/a, ${result.user.name}!`,
      message: isAdmin ? 'Sesión activa como Administrador.' : 'Tu sesión ya está activa.',
    });
  }

  async function handleResendVerification(emailToResend?: string) {
    const targetEmail = (emailToResend || loginEmail || regSuccessEmail).trim();
    if (!isValidEmail(targetEmail)) {
      notifyError('Email inválido', 'Ingresá un email válido para reenviar la verificación.');
      return;
    }
    setSubmitting(true);
    const res = await resendVerificationAccount(targetEmail);
    setSubmitting(false);
    if (!res.ok) {
      notifyError('No pudimos reenviar el correo', res.error);
      return;
    }
    setResendDelivery(res.emailDelivery);
    setRegDelivery(res.emailDelivery);
    if (res.emailDelivery.estado === 'enviado_smtp') {
      notifySuccess(
        'Código de verificación enviado',
        `Enviamos un nuevo código de 6 dígitos a ${targetEmail}.`,
      );
    } else {
      notifyError(
        'No pudimos enviar el correo',
        res.emailDelivery.errorDetalle || 'Intentá reenviar el código en unos segundos.',
      );
    }
  }

  async function handleRegisterSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    const validationError = validateRegisterInput({
      name: regName,
      email: regEmail,
      whatsapp: regWhatsapp,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });

    if (validationError) {
      setRegError(validationError);
      if (regName.trim().length < 2) {
        focusAuthField('reg-name');
      } else if (!regEmail.trim() || !isValidEmail(regEmail)) {
        focusAuthField('reg-email');
      } else if (!isValidPhoneFormat(regWhatsapp)) {
        focusAuthField('reg-wa');
      } else if (!passwordStrength.isValid) {
        focusAuthField('reg-pass');
      } else {
        focusAuthField('reg-confirm');
      }
      return;
    }

    setSubmitting(true);
    const result = await registerAccount({
      name: regName,
      email: regEmail,
      whatsapp: regWhatsapp,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });
    setSubmitting(false);

    if (!result.ok) {
      setRegError(result.error);
      notifyError('Error al crear la cuenta', result.error);
      return;
    }

    setRegError('');
    setRegPassword('');
    setRegConfirmPassword('');
    setRegSuccessEmail(result.email);
    setRegDelivery(result.emailDelivery);
    setLoginEmail(result.email);
    setLoginPassword('');
    if (result.emailDelivery.estado === 'enviado_smtp') {
      notifySuccess(
        'Código enviado a tu correo',
        `Enviamos un código de 6 dígitos a ${result.email} para activar tu cuenta.`,
      );
    } else {
      notifyError(
        'No pudimos enviar el correo',
        result.emailDelivery.errorDetalle ||
          'Tu cuenta fue registrada, pero no pudimos entregar el código en este momento. Intentá reenviar.',
      );
    }
  }

  async function handleRecoverySubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    if (!isValidEmail(recoveryEmail)) {
      const msg = 'Escribí un email válido para enviarte el enlace de recuperación.';
      setRecoveryError(msg);
      focusAuthField('rec-email');
      return;
    }

    setSubmitting(true);
    const res = await requestPasswordRecoveryAccount(recoveryEmail);
    setSubmitting(false);

    if (!res.ok) {
      setRecoveryError(res.error);
      notifyError('No pudimos procesar la solicitud', res.error);
      return;
    }

    setRecoveryError('');
    setRecoverySent(true);
    setRecoveryMessage(res.message);
    setRecoveryDelivery(res.emailDelivery);
    notifySuccess('Solicitud enviada', res.message);
  }

  return {
    user,
    hydrated,
    verifiedWithServer,
    transition,
    mode,
    submitting,
    isRecoveryOpen,
    recoveryEmail,
    recoveryError,
    recoverySent,
    recoveryMessage,
    recoveryDelivery,
    loginEmail,
    loginPassword,
    requiresAdminOtp,
    adminOtp,
    setAdminOtp: (v: string) => setAdminOtp(v.replace(/\D/g, '').slice(0, 6)),
    rememberMe,
    showLoginPassword,
    loginError,
    needsEmailVerification,
    resendDelivery,
    regName,
    regEmail,
    regWhatsapp,
    regPassword,
    regConfirmPassword,
    showRegPassword,
    showRegConfirmPassword,
    regError,
    regSuccessEmail,
    regDelivery,
    generatedCopied,
    capsLockOn,
    passwordStrength,
    passwordsMatch,
    passwordsMismatch,
    switchMode,
    openRecovery,
    closeRecovery,
    setRecoveryEmail: (v: string) => {
      setRecoveryEmail(v);
      setRecoveryError('');
    },
    setLoginEmail: (v: string) => {
      setLoginEmail(v);
      setRequiresAdminOtp(false);
      setAdminOtp('');
      setLoginError('');
      setNeedsEmailVerification(false);
    },
    setLoginPassword: (v: string) => {
      setLoginPassword(v);
      setLoginError('');
    },
    setRememberMe,
    toggleShowLoginPassword: () => setShowLoginPassword((prev) => !prev),
    setRegName: (v: string) => {
      setRegName(v);
      setRegError('');
    },
    setRegEmail: (v: string) => {
      setRegEmail(v);
      setRegError('');
    },
    setRegWhatsapp: (v: string) => {
      setRegWhatsapp(v);
      setRegError('');
    },
    setRegPassword: (v: string) => {
      setGeneratedCopied(false);
      setRegPassword(v);
      setRegError('');
    },
    setRegConfirmPassword: (v: string) => {
      setRegConfirmPassword(v);
      setRegError('');
    },
    toggleShowRegPassword: () => setShowRegPassword((prev) => !prev),
    toggleShowRegConfirmPassword: () => setShowRegConfirmPassword((prev) => !prev),
    handleCapsLockCheck,
    handleSuggestPassword,
    handleLoginSubmit,
    handleRegisterSubmit,
    handleRecoverySubmit,
    handleResendVerification,
    completeVerificationLogin,
    resetRegistrationSuccess: () => {
      setRegSuccessEmail('');
      setRegDelivery(null);
      setRegPassword('');
      setRegConfirmPassword('');
      switchMode('login');
    },
  };
}
