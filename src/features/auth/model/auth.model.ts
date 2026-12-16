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

interface AuthVisualCopy {
  badgeLabel: string;
  title: string;
  subtitle: string;
  highlights: string[];
  image: string;
  imageAlt: string;
  switchPrompt: string;
  switchCta: string;
  switchIcon: 'login' | 'register';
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

export const AUTH_COPY: Record<AuthVisualKey, AuthVisualCopy> = {
  login: {
    badgeLabel: 'Nuevo por acá',
    title: '¿Primera vez en PFstudio?',
    subtitle:
      'Sumate en un minuto y guardá tus diseños, pedidos y muestras digitales para volver cuando quieras.',
    highlights: ['Muestra previa gratis', 'Desde 1 unidad', 'Envíos a todo el país'],
    image: '/images/auth-login-visual.jpg',
    imageAlt:
      'Taza cerámica y botella térmica personalizadas con diseño geométrico CMYK sobre mesa de estudio luminosa',
    switchPrompt: '¿Todavía no tenés cuenta?',
    switchCta: 'Crear mi cuenta',
    switchIcon: 'register',
  },
  register: {
    badgeLabel: '¡Qué lindo que te sumes!',
    title: 'Tus ideas, listas para cobrar vida.',
    subtitle:
      'Te acompañamos en cada paso: elegís el producto, aprobás la vista previa por WhatsApp y nosotros lo estampamos.',
    highlights: ['Colores vibrantes HD', 'Atención cercana', 'Listo en 48 hs hábiles'],
    image: '/images/auth-register-visual.jpg',
    imageAlt:
      'Remera, tote bag, taza sublimada y muestras de color dispuestas sobre tela natural con luz de taller',
    switchPrompt: '¿Ya sos parte de PFstudio?',
    switchCta: 'Iniciar sesión',
    switchIcon: 'login',
  },
  recovery: {
    badgeLabel: 'Te ayudamos a volver',
    title: 'Tranquilo, a cualquiera le pasa.',
    subtitle:
      'Te mandamos un enlace seguro a tu correo para crear una clave nueva en segundos. Tus pedidos siguen intactos.',
    highlights: ['Enlace seguro', 'Sin perder tus datos', 'Listo en segundos'],
    image: '/images/auth-recovery-visual.jpg',
    imageAlt:
      'Rincón luminoso de estudio con cuaderno de tapa dura, taza de café y bolígrafo sobre escritorio cálido',
    switchPrompt: '¿Ya recordaste tu clave?',
    switchCta: 'Volver a ingresar',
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
  if (user.perfil.codigo !== 'admin') {
    return '/';
  }
  return (
    user.modulos.find((m) => m.codigo === 'dashboard')?.ruta ||
    user.modulos[0]?.ruta ||
    '/'
  );
}
