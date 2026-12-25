import { isValidEmailFormat, isValidPhoneFormat } from '@shared/lib/validation';
import { evaluatePassword } from './password.model';

export type AuthMode = 'login' | 'register';

export type AuthVisualKey = 'login' | 'register' | 'recovery';

export type AuthTransitionKind = 'login' | 'logout';

interface AuthTransitionState {
  kind: AuthTransitionKind;
  userName?: string;
  exiting: boolean;
}

interface AuthModuleSummary {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  ruta: string;
  icono: string;
  orden: number;
}

interface AuthProfileSummary {
  id: number;
  codigo: string;
  nombre: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  whatsapp?: string;
  emailVerificado: boolean;
  perfil: AuthProfileSummary;
  modulos: AuthModuleSummary[];
}

export interface AuthSessionState {
  user: AuthUser | null;
  hydrated: boolean;
  verifiedWithServer: boolean;
  transition: AuthTransitionState | null;
}

export interface EmailDeliveryInfo {
  outboxId: number;
  estado: 'enviado_smtp' | 'simulado_local' | 'error';
  errorDetalle: string | null;
  previewUrl: string | null;
  previewCode?: string | null;
}

interface RegisterPayload {
  name: string;
  email: string;
  whatsapp?: string;
  password: string;
  confirmPassword: string;
}

export const AUTH_LOADER_DURATION_MS = 1400;
export const AUTH_LOADER_EXIT_MS = 280;

export function getAuthLoaderCopy(
  kind: AuthTransitionKind,
  userName?: string,
): { eyebrow: string; message: string; submessage: string } {
  const firstName = userName?.trim().split(' ')[0];

  if (kind === 'logout') {
    return {
      eyebrow: 'Cerrando sesión',
      message: `Hasta pronto${firstName ? `, ${firstName}` : ''}`,
      submessage: 'Tus pedidos y diseños quedan guardados en tu cuenta.',
    };
  }

  return {
    eyebrow: 'Ingresando a tu cuenta',
    message: `Hola de nuevo${firstName ? `, ${firstName}` : ''}`,
    submessage: 'Cargando tus pedidos, presupuestos y diseños guardados.',
  };
}

export const AUTH_COPY = {
  login: {
    title: '¿Primera vez por acá?',
    subtitle: 'Creá tu cuenta para seguir tus pedidos y volver a pedir tus favoritos.',
    switchCta: 'Crear cuenta',
  },
  register: {
    title: '¿Ya tenés cuenta?',
    subtitle: 'Ingresá para revisar tus pedidos y ver en qué etapa están.',
    switchCta: 'Iniciar sesión',
  },
  recovery: {
    title: '¿Ya la recordaste?',
    subtitle: 'Podés volver a iniciar sesión con tu contraseña actual.',
    switchCta: 'Volver al inicio de sesión',
  },
} satisfies Record<AuthVisualKey, { title: string; subtitle: string; switchCta: string }>;

export const SESSION_STORAGE_KEY = 'pfstudio_auth_session_v1';

interface CachedSessionEnvelope {
  user: AuthUser;
  cachedAt: number;
}

export function isValidEmail(email: string): boolean {
  return isValidEmailFormat(email);
}

export function validateLoginInput(email: string, password: string): string | null {
  if (!email.trim()) {
    return 'El campo "Email" es obligatorio.';
  }
  if (!isValidEmail(email)) {
    return 'Escribí un formato de email válido para continuar.';
  }
  if (!password) {
    return 'El campo "Contraseña" es obligatorio.';
  }
  return null;
}

export function validateRegisterInput(payload: RegisterPayload): string | null {
  if (!payload.name.trim()) {
    return 'El campo "Nombre" es obligatorio.';
  }
  if (payload.name.trim().length < 2) {
    return 'Contanos tu nombre (al menos 2 letras).';
  }
  if (!payload.email.trim()) {
    return 'El campo "Email" es obligatorio.';
  }
  if (!isValidEmail(payload.email)) {
    return 'Escribí un formato de email válido (ej: nombre@dominio.com).';
  }
  if (payload.whatsapp && !isValidPhoneFormat(payload.whatsapp)) {
    return 'El formato de WhatsApp/teléfono no es válido.';
  }
  const strength = evaluatePassword(payload.password);
  if (!strength.isValid) {
    const missing = strength.checks.find((c) => !c.met);
    return missing
      ? `Tu contraseña debe cumplir: ${missing.label.toLowerCase()}.`
      : 'La contraseña todavía no cumple todos los requisitos.';
  }
  if (!payload.confirmPassword) {
    return 'Confirmá tu contraseña para continuar.';
  }
  if (payload.password !== payload.confirmPassword) {
    return 'Las contraseñas no coinciden.';
  }
  return null;
}

export interface ServerUserPayload {
  id: number;
  nombre: string;
  email: string;
  whatsapp?: string;
  emailVerificado: boolean;
  perfil: AuthProfileSummary;
  modulos: AuthModuleSummary[];
}

export function mapServerUserToAuthUser(raw: ServerUserPayload): AuthUser {
  return {
    id: raw.id,
    name: raw.nombre,
    email: raw.email,
    whatsapp: raw.whatsapp,
    emailVerificado: raw.emailVerificado,
    perfil: raw.perfil,
    modulos: Array.isArray(raw.modulos) ? raw.modulos : [],
  };
}

export function loadStoredSession(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSessionEnvelope> & Partial<AuthUser>;
    const candidate = parsed.user && typeof parsed.user === 'object' ? parsed.user : parsed;
    if (
      typeof candidate.id === 'number' &&
      typeof candidate.name === 'string' &&
      typeof candidate.email === 'string' &&
      candidate.perfil &&
      typeof candidate.perfil.codigo === 'string'
    ) {
      return {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        whatsapp: typeof candidate.whatsapp === 'string' ? candidate.whatsapp : undefined,
        emailVerificado: Boolean(candidate.emailVerificado),
        perfil: candidate.perfil,
        modulos: Array.isArray(candidate.modulos) ? candidate.modulos : [],
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(user: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!user) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      const envelope: CachedSessionEnvelope = {
        user,
        cachedAt: Date.now(),
      };
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(envelope));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function userHasModule(user: AuthUser | null, moduleCode: string): boolean {
  if (!user) return false;
  return user.modulos.some((m) => m.codigo === moduleCode);
}

export function getDefaultAuthorizedRoute(user: AuthUser): string {
  if (user.perfil.codigo !== 'admin') {
    return '/';
  }
  return (
    user.modulos.find((m) => m.codigo === 'dashboard')?.ruta ||
    user.modulos[0]?.ruta ||
    '/'
  );
}
