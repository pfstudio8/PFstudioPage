import { isValidEmailFormat, isValidPhoneFormat } from '@shared/lib/validation';
import { evaluatePassword } from './password.model';

export type AuthMode = 'login' | 'register';

export type AuthVisualKey = 'login' | 'register' | 'recovery';

export type AuthTransitionKind = 'login' | 'register' | 'logout';

export interface AuthTransitionState {
  kind: AuthTransitionKind;
  userName?: string;
  exiting: boolean;
}

export interface AuthModuleSummary {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  ruta: string;
  icono: string;
  orden: number;
}

export interface AuthProfileSummary {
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

export interface RegisterPayload {
  name: string;
  email: string;
  whatsapp?: string;
  password: string;
  confirmPassword: string;
}

export interface AuthVisualCopy {
  badgeLabel: string;
  badgeIcon: 'verified' | 'award' | 'lock';
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  panelBgClass: string;
  switchPrompt: string;
  switchCta: string;
  switchIcon: 'login' | 'register';
}

export const AUTH_LOADER_DURATION_MS = 1400;
export const AUTH_LOADER_EXIT_MS = 280;

export function getAuthLoaderCopy(
  kind: AuthTransitionKind,
  userName?: string,
): { eyebrow: string; message: string; submessage: string; footerNote: string } {
  const firstName = userName?.trim().split(' ')[0];

  if (kind === 'register') {
    return {
      eyebrow: 'Creando tu espacio',
      message: `¡Bienvenida/o a PFstudio${firstName ? `, ${firstName}` : ''}!`,
      submessage: 'Qué lindo sumarte. Estamos preparando un rincón especial para tus ideas.',
      footerNote: 'Hecho con cariño para tus diseños',
    };
  }

  if (kind === 'logout') {
    return {
      eyebrow: 'Hasta pronto',
      message: `¡Gracias por tu visita${firstName ? `, ${firstName}` : ''}!`,
      submessage: 'Tus diseños y pedidos quedan guardados esperando tu regreso.',
      footerNote: 'Te esperamos cuando quieras volver',
    };
  }

  return {
    eyebrow: 'Bienvenida/o de nuevo',
    message: `Qué alegría verte${firstName ? `, ${firstName}` : ''}.`,
    submessage: 'Estamos preparando tu taller para que sigas creando sin pausas.',
    footerNote: 'Tu espacio creativo ya está listo',
  };
}

export const AUTH_COPY: Record<AuthVisualKey, AuthVisualCopy> = {
  login: {
    badgeLabel: 'Muestras digitales sin cargo',
    badgeIcon: 'verified',
    title: 'Qué alegría verte de nuevo.',
    subtitle:
      'Tus diseños, presupuestos y pedidos quedan siempre guardados en un mismo lugar, listos para seguir creando.',
    image: '/images/auth-studio.jpg',
    imageAlt:
      'Escritorio luminoso de PFstudio con cuaderno geométrico CMYK, tarjetas de muestras de color y taza cerámica personalizada',
    panelBgClass: 'bg-surface-low/85',
    switchPrompt: '¿Todavía no tenés cuenta?',
    switchCta: 'Crear cuenta',
    switchIcon: 'register',
  },
  register: {
    badgeLabel: 'Diseño + Impresión a medida',
    badgeIcon: 'award',
    title: 'Creá algo bien tuyo.',
    subtitle:
      'Guardá tus ideas, seguí cada etapa de tus pedidos y recibí muestras digitales sin cargo antes de imprimir.',
    image: '/images/hero-showcase.jpg',
    imageAlt:
      'Bolsa tote de algodón orgánico, remera, taza cerámica y botella térmica sublimadas con diseño botánico geométrico CMYK en PFstudio',
    panelBgClass: 'bg-surface-low/85',
    switchPrompt: '¿Ya tenés cuenta?',
    switchCta: 'Iniciar sesión',
    switchIcon: 'login',
  },
  recovery: {
    badgeLabel: 'Acceso seguro',
    badgeIcon: 'lock',
    title: 'Volvé a tus diseños en segundos.',
    subtitle:
      'Tus proyectos, muestras digitales y pedidos siguen intactos esperándote en tu cuenta de PFstudio.',
    image: '/images/gallery-corporate.jpg',
    imageAlt:
      'Ambiente cálido de estudio PFstudio con cuadernos personalizados, muestras de color y artículos sublimados bajo luz natural',
    panelBgClass: 'bg-auth-surface-low',
    switchPrompt: '¿Recordaste tu contraseña?',
    switchCta: 'Iniciar sesión',
    switchIcon: 'login',
  },
};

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
  return (
    user.modulos.find((m) => m.codigo === 'dashboard')?.ruta ||
    user.modulos[0]?.ruta ||
    '/'
  );
}
