import { useEffect, useSyncExternalStore } from 'react';
import { ApiError, apiFetch } from '@shared/lib/api';
import { notifyError, notifyInfo, queueFlashNotification } from '@shared/ui/notifications';
import {
  AUTH_LOADER_DURATION_MS,
  AUTH_LOADER_EXIT_MS,
  clearLegacyStoredSession,
  mapServerUserToAuthUser,
  saveStoredSession,
  SESSION_STORAGE_KEY,
  type AuthSessionState,
  type AuthTransitionKind,
  type AuthUser,
  type EmailDeliveryInfo,
  type ServerUserPayload,
} from '../model/auth.model';

const SERVER_SNAPSHOT: AuthSessionState = {
  user: null,
  hydrated: false,
  verifiedWithServer: false,
  transition: null,
};

let state: AuthSessionState = { ...SERVER_SNAPSHOT };
const listeners = new Set<() => void>();
let activeTimers: ReturnType<typeof setTimeout>[] = [];
let activeTransitionId = 0;
let sessionEpoch = 0;
let serverSyncPromise: Promise<AuthUser | null> | null = null;
let storageListenerAttached = false;

function invalidatePendingServerSync() {
  sessionEpoch += 1;
  serverSyncPromise = null;
}

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function clearTransitionTimers() {
  for (const timer of activeTimers) {
    clearTimeout(timer);
  }
  activeTimers = [];
}

function runAuthTransition(
  kind: AuthTransitionKind,
  userName: string | undefined,
  onCommit: () => void,
  onComplete?: (finishTransition: () => void) => void,
) {
  if (state.transition && !state.transition.exiting) {
    return;
  }

  clearTransitionTimers();
  const transitionId = ++activeTransitionId;

  state = {
    ...state,
    transition: {
      kind,
      userName,
      exiting: false,
    },
  };
  emit();

  let finished = false;
  const finishTransition = () => {
    if (finished || transitionId !== activeTransitionId || !state.transition) {
      return;
    }
    finished = true;

    state = {
      ...state,
      transition: {
        ...state.transition,
        exiting: true,
      },
    };
    emit();

    const cleanupTimer = setTimeout(() => {
      if (transitionId !== activeTransitionId) {
        return;
      }
      state = {
        ...state,
        transition: null,
      };
      emit();
      activeTimers = [];
    }, AUTH_LOADER_EXIT_MS);

    activeTimers.push(cleanupTimer);
  };

  const commitTimer = setTimeout(() => {
    if (transitionId !== activeTransitionId) {
      return;
    }
    onCommit();
    if (onComplete) {
      onComplete(finishTransition);
      return;
    }

    finishTransition();
  }, AUTH_LOADER_DURATION_MS);

  activeTimers.push(commitTimer);
}

export async function refreshSessionFromServer(): Promise<AuthUser | null> {
  if (typeof window === 'undefined') return null;
  if (serverSyncPromise) return serverSyncPromise;

  const requestEpoch = sessionEpoch;
  const currentPromise = apiFetch<{ authenticated: boolean; user: ServerUserPayload | null }>(
    '/api/auth/me',
  )
    .then((res) => {
      if (requestEpoch !== sessionEpoch) {
        return state.user;
      }
      const nextUser = res.authenticated && res.user ? mapServerUserToAuthUser(res.user) : null;
      if (!nextUser) saveStoredSession(null);
      state = {
        ...state,
        user: nextUser,
        hydrated: true,
        verifiedWithServer: true,
      };
      emit();
      return nextUser;
    })
    .catch(() => {
      if (requestEpoch !== sessionEpoch) {
        return state.user;
      }
      // Fail closed on verification errors so stale localStorage PII is never promoted as server-verified
      saveStoredSession(null);
      state = {
        ...state,
        user: null,
        hydrated: true,
        verifiedWithServer: true,
      };
      emit();
      return null;
    })
    .finally(() => {
      if (serverSyncPromise === currentPromise) {
        serverSyncPromise = null;
      }
    });

  serverSyncPromise = currentPromise;
  return currentPromise;
}

function hydrateAuthSession() {
  if (typeof window === 'undefined') return;

  if (!storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener('storage', (e) => {
      if (e.key === SESSION_STORAGE_KEY) {
        invalidatePendingServerSync();
        // Storage changes are hints only. Identity and permissions come from the server.
        state = { ...state, user: null, hydrated: true, verifiedWithServer: false };
        emit();
        void refreshSessionFromServer();
      }
    });
  }

  if (!state.hydrated) {
    clearLegacyStoredSession();
    state = { ...state, user: null, hydrated: true };
    emit();
  }

  if (!state.verifiedWithServer) {
    void refreshSessionFromServer();
  }
}

export async function loginAccount(
  email: string,
  password: string,
  rememberMe = true,
  onComplete?: (user: AuthUser) => void,
  adminOtp?: string,
): Promise<
  | { ok: true; user: AuthUser }
  | { ok: false; error: string; code?: string }
> {
  try {
    const data = await apiFetch<{ user: ServerUserPayload }>('/api/auth/login', {
      method: 'POST',
      json: { email, password, rememberMe, ...(adminOtp ? { adminOtp } : {}) },
    });

    const authUser = mapServerUserToAuthUser(data.user);
    invalidatePendingServerSync();
    saveStoredSession(authUser);

    runAuthTransition(
      'login',
      authUser.name,
      () => {
        state = {
          ...state,
          user: authUser,
          hydrated: true,
          verifiedWithServer: true,
        };
        emit();
      },
      onComplete ? () => onComplete(authUser) : undefined,
    );

    return { ok: true, user: authUser };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message, code: err.code };
    }
    return { ok: false, error: 'No pudimos conectar con el servidor. Intentá nuevamente.' };
  }
}

export async function registerAccount(
  payload: {
    name: string;
    email: string;
    whatsapp?: string;
    password: string;
    confirmPassword: string;
  },
): Promise<
  | { ok: true; email: string; nombre: string; emailDelivery: EmailDeliveryInfo }
  | { ok: false; error: string }
> {
  try {
    const data = await apiFetch<{
      email: string;
      nombre: string;
      verificationRequired: boolean;
      emailDelivery: EmailDeliveryInfo;
    }>('/api/auth/register', {
      method: 'POST',
      json: payload,
    });

    return {
      ok: true,
      email: data.email,
      nombre: data.nombre,
      emailDelivery: data.emailDelivery,
    };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'No pudimos completar el registro. Intentá nuevamente.' };
  }
}

export async function verifyEmailOtpAccount(
  email: string,
  code: string,
): Promise<
  | { ok: true; email: string; nombre: string; user: AuthUser | null }
  | { ok: false; error: string }
> {
  try {
    const data = await apiFetch<{
      verified: boolean;
      email: string;
      nombre: string;
      user?: ServerUserPayload;
    }>('/api/auth/verify-email', {
      method: 'POST',
      json: { email, code },
    });

    let authUser: AuthUser | null = null;
    if (data.user) {
      authUser = mapServerUserToAuthUser(data.user);
      invalidatePendingServerSync();
      saveStoredSession(authUser);
    }

    return { ok: true, email: data.email, nombre: data.nombre, user: authUser };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'No pudimos validar el código. Intentá nuevamente.' };
  }
}

export async function resendVerificationAccount(
  email: string,
): Promise<
  | { ok: true; emailDelivery: EmailDeliveryInfo }
  | { ok: false; error: string }
> {
  try {
    const data = await apiFetch<{ sent: boolean; emailDelivery: EmailDeliveryInfo }>(
      '/api/auth/resend-verification',
      {
        method: 'POST',
        json: { email },
      },
    );
    return { ok: true, emailDelivery: data.emailDelivery };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'No pudimos reenviar el correo de verificación.' };
  }
}

export async function requestPasswordRecoveryAccount(
  email: string,
): Promise<
  | { ok: true; message: string; emailDelivery: EmailDeliveryInfo | null }
  | { ok: false; error: string }
> {
  try {
    const data = await apiFetch<{
      sent: boolean;
      message: string;
      emailDelivery: EmailDeliveryInfo | null;
    }>('/api/auth/forgot-password', {
      method: 'POST',
      json: { email },
    });
    return { ok: true, message: data.message, emailDelivery: data.emailDelivery };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'No pudimos enviar el enlace de recuperación.' };
  }
}

function isProtectedAccountPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return (
    clean === '/panel' ||
    clean.startsWith('/panel/') ||
    clean === '/mi-perfil' ||
    clean.startsWith('/mi-perfil/') ||
    clean === '/mis-pedidos' ||
    clean.startsWith('/mis-pedidos/')
  );
}

export async function updateOwnProfileAccount(payload: {
  name: string;
  whatsapp?: string;
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
}): Promise<
  | { ok: true; user: AuthUser; passwordChanged: boolean }
  | { ok: false; error: string }
> {
  try {
    const res = await apiFetch<{ user: ServerUserPayload; passwordChanged?: boolean }>(
      '/api/auth/me',
      {
        method: 'PATCH',
        json: payload,
      },
    );
    const updatedUser = mapServerUserToAuthUser(res.user);
    saveStoredSession(updatedUser);
    state = {
      ...state,
      user: updatedUser,
      hydrated: true,
      verifiedWithServer: true,
    };
    emit();
    return {
      ok: true,
      user: updatedUser,
      passwordChanged: Boolean(res.passwordChanged),
    };
  } catch (err) {
    if (err instanceof ApiError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: 'No pudimos guardar los cambios de tu perfil.' };
  }
}

export function logoutAccount(redirectPath?: string) {
  if (state.transition && (!state.transition.exiting || state.transition.kind === 'logout')) {
    return;
  }

  invalidatePendingServerSync();
  const currentName = state.user?.name;

  // Clear localStorage session and cart PII immediately so a fast reload/navigation never resurrects it
  saveStoredSession(null);
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.removeItem('pfstudio_cart_v1');
    }
  } catch {
    // Ignore storage access errors
  }

  let logoutOk = false;
  const logoutReq = apiFetch('/api/auth/logout', { method: 'POST' })
    .then(() => {
      logoutOk = true;
    })
    .catch(() => {
      logoutOk = false;
    });

  runAuthTransition(
    'logout',
    currentName,
    () => {
      saveStoredSession(null);
      state = {
        ...state,
        user: null,
        hydrated: true,
        verifiedWithServer: true,
      };
      emit();
    },
    (finishTransition) => {
      void logoutReq.finally(() => {
        if (!logoutOk) {
          notifyError(
            'Error al cerrar sesión',
            'No pudimos confirmar el cierre de sesión en el servidor. Recargá la página e intentá nuevamente.',
          );
          finishTransition();
          return;
        }

        if (redirectPath) {
          queueFlashNotification({
            tone: 'info',
            title: 'Sesión cerrada',
            message: 'Cerraste sesión correctamente.',
          });
          if (typeof window !== 'undefined') {
            window.location.assign(redirectPath);
          } else {
            finishTransition();
          }
          return;
        }

        if (typeof window !== 'undefined' && isProtectedAccountPath(window.location.pathname)) {
          queueFlashNotification({
            tone: 'info',
            title: 'Sesión cerrada',
            message: 'Cerraste sesión correctamente.',
          });
          window.location.assign('/acceso');
          return;
        }

        notifyInfo('Sesión cerrada', 'Cerraste sesión correctamente.');
        finishTransition();
      });
    },
  );
}

export function subscribeAuthSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAuthSessionSnapshot(): AuthSessionState {
  return state;
}

function getServerSnapshot(): AuthSessionState {
  return SERVER_SNAPSHOT;
}

export function useAuthSession(): AuthSessionState & {
  loginAccount: typeof loginAccount;
  registerAccount: typeof registerAccount;
  logoutAccount: typeof logoutAccount;
  refreshSessionFromServer: typeof refreshSessionFromServer;
} {
  const snapshot = useSyncExternalStore(
    subscribeAuthSession,
    getAuthSessionSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    hydrateAuthSession();
  }, []);

  return {
    ...snapshot,
    loginAccount,
    registerAccount,
    logoutAccount,
    refreshSessionFromServer,
  };
}
