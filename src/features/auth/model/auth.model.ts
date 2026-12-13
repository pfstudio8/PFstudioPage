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
      eyebrow: 'Creando tu cuenta',
      message: `Te damos la bienvenida${firstName ? `, ${firstName}` : ''}`,
      submessage: 'Preparamos tu espacio y enviamos el código de verificación a tu correo.',
      footerNote: 'Taller PFstudio listo para tus diseños',
    };
  }

  if (kind === 'logout') {
    return {
      eyebrow: 'Cerrando sesión',
      message: `Hasta pronto${firstName ? `, ${firstName}` : ''}`,
      submessage: 'Tus pedidos y diseños quedan guardados en tu cuenta.',
      footerNote: 'Volvé cuando quieras retomar tu pedido',
    };
  }

  return {
    eyebrow: 'Ingresando a tu cuenta',
    message: `Hola de nuevo${firstName ? `, ${firstName}` : ''}`,
    submessage: 'Cargando tus pedidos, presupuestos y diseños guardados.',
    footerNote: 'Tu espacio en PFstudio ya está listo',
  };
}

export const AUTH_COPY: Record<AuthVisualKey, AuthVisualCopy> = {
  login: {
    badgeLabel: 'Muestra digital sin cargo',
    badgeIcon: 'verified',
    title: 'Retomá tus pedidos donde los dejaste.',
    subtitle:
      'Consultá el estado de tus entregas, revisá presupuestos y repetí pedidos en un solo lugar.',
    image: '/images/auth-studio.jpg',
    imageAlt:
      'Escritorio de PFstudio con cuaderno geométrico CMYK, tarjetas de muestras de color y taza cerámica personalizada',
    panelBgClass: 'bg-surface-low',
    switchPrompt: '¿Todavía no tenés cuenta?',
    switchCta: 'Crear cuenta',
    switchIcon: 'register',
  },
  register: {
    badgeLabel: 'Producción en 48 hs hábiles',
    badgeIcon: 'award',
    title: 'Creá tu cuenta y guardá tus diseños.',
    subtitle:
      'Seguí cada etapa de tus pedidos y aprobá la vista previa digital antes de estampar.',
    image: '/images/hero-showcase.jpg',
    imageAlt:
      'Bolsa tote, remera, taza cerámica y botella térmica sublimadas a todo color en PFstudio',
    panelBgClass: 'bg-surface-low',
    switchPrompt: '¿Ya tenés cuenta?',
    switchCta: 'Iniciar sesión',
    switchIcon: 'login',
  },
  recovery: {
    badgeLabel: 'Acceso protegido',
    badgeIcon: 'lock',
    title: 'Recuperá el acceso en un minuto.',
    subtitle:
      'Tus pedidos, facturas y archivos siguen resguardados en tu cuenta de PFstudio.',
    image: '/images/gallery-corporate.jpg',
    imageAlt:
      'Kits corporativos sublimados de PFstudio con taza, botella térmica y tote bag',
    panelBgClass: 'bg-surface-low',
    switchPrompt: '¿Recordaste tu clave?',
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
