import { MAX_PASSWORD_LENGTH } from './crypto.mjs';

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const PHONE_REGEX = /^[+\d][\d\s\-()]{6,20}$/;
const CODE_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const UPPERCASE_RE = /[A-Z]/;
const LOWERCASE_RE = /[a-z]/;
const SPECIAL_CHAR_RE = /[^A-Za-z0-9\s]/;

export class ValidationError extends Error {
  constructor(message, status = 400, field = null) {
    super(message);
    this.name = 'ValidationError';
    this.status = status;
    this.field = field;
  }
}

export function requireString(value, fieldLabel, { min = 1, max = 200, field = null } = {}) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`El campo "${fieldLabel}" es obligatorio.`, 400, field);
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    throw new ValidationError(
      `El campo "${fieldLabel}" debe tener al menos ${min} caracteres.`,
      400,
      field,
    );
  }
  if (trimmed.length > max) {
    throw new ValidationError(
      `El campo "${fieldLabel}" no puede superar los ${max} caracteres.`,
      400,
      field,
    );
  }
  return trimmed;
}

export function optionalString(value, fieldLabel, { max = 300, field = null } = {}) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new ValidationError(`Formato inválido en "${fieldLabel}".`, 400, field);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) {
    throw new ValidationError(
      `El campo "${fieldLabel}" no puede superar los ${max} caracteres.`,
      400,
      field,
    );
  }
  return trimmed;
}

export function validateEmailAddress(value, field = 'email') {
  const email = requireString(value, 'Email', { min: 5, max: 160, field }).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new ValidationError('Ingresá un formato de email válido (ej: nombre@dominio.com).', 400, field);
  }
  return email;
}

export function validateOptionalPhone(value, field = 'whatsapp') {
  const cleaned = optionalString(value, 'Teléfono / WhatsApp', { max: 30, field });
  if (!cleaned) return null;
  if (!PHONE_REGEX.test(cleaned)) {
    throw new ValidationError(
      'El formato de teléfono es inválido (usá solo números, espacios, guiones o +).',
      400,
      field,
    );
  }
  return cleaned;
}

export function validateCodeFormat(value, fieldLabel = 'Código', field = 'codigo') {
  const raw = requireString(value, fieldLabel, { min: 2, max: 40, field }).toLowerCase();
  if (!CODE_REGEX.test(raw)) {
    throw new ValidationError(
      `El campo "${fieldLabel}" solo admite minúsculas, números, guiones y guion bajo (ej: "tazas_pro").`,
      400,
      field,
    );
  }
  return raw;
}

export function validatePasswordPolicy(password, field = 'password') {
  if (typeof password !== 'string' || password.length === 0) {
    throw new ValidationError('El campo "Contraseña" es obligatorio.', 400, field);
  }
  if (password.length < 8) {
    throw new ValidationError('La contraseña debe tener al menos 8 caracteres.', 400, field);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new ValidationError(
      `La contraseña no puede superar los ${MAX_PASSWORD_LENGTH} caracteres.`,
      400,
      field,
    );
  }
  if (!UPPERCASE_RE.test(password) || !LOWERCASE_RE.test(password)) {
    throw new ValidationError(
      'La contraseña debe incluir al menos una letra mayúscula y una minúscula.',
      400,
      field,
    );
  }
  if (!SPECIAL_CHAR_RE.test(password)) {
    throw new ValidationError(
      'La contraseña debe incluir al menos un carácter especial (ej: . @ ! # *).',
      400,
      field,
    );
  }
  return password;
}

export function validatePasswordConfirmation(password, confirmPassword) {
  if (typeof confirmPassword !== 'string' || confirmPassword.length === 0) {
    throw new ValidationError('Confirmá tu contraseña.', 400, 'confirmPassword');
  }
  if (password !== confirmPassword) {
    throw new ValidationError('Las contraseñas no coinciden.', 400, 'confirmPassword');
  }
}

export function validateNumberRange(value, fieldLabel, { min = 0, max = 100000000, integer = false, field = null } = {}) {
  if (value === undefined || value === null || value === '') {
    throw new ValidationError(`El campo "${fieldLabel}" es obligatorio.`, 400, field);
  }
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value.trim()))) {
    throw new ValidationError(`El campo "${fieldLabel}" debe ser un número válido.`, 400, field);
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new ValidationError(`El campo "${fieldLabel}" debe ser un número válido.`, 400, field);
  }
  if (integer && !Number.isSafeInteger(num)) {
    throw new ValidationError(`El campo "${fieldLabel}" debe ser un número entero.`, 400, field);
  }
  if (num < min || num > max) {
    throw new ValidationError(
      `El campo "${fieldLabel}" debe estar entre ${min} y ${max}.`,
      400,
      field,
    );
  }
  return num;
}

export function validateHexColor(value, fieldLabel = 'Color', field = 'color') {
  const color = requireString(value, fieldLabel, { min: 7, max: 7, field });
  if (!HEX_COLOR_REGEX.test(color)) {
    throw new ValidationError(`El campo "${fieldLabel}" debe ser un color hexadecimal (#RRGGBB).`, 400, field);
  }
  return color.toUpperCase();
}

export function validateSafeImageUrl(value, field = 'imagen') {
  const cleaned = optionalString(value, 'Imagen', { max: 300, field });
  if (!cleaned) return '/images/product-taza.jpg';
  if (/[\u0000-\u001f\u007f\\]/.test(cleaned)) {
    throw new ValidationError('La URL o ruta de imagen contiene caracteres inválidos.', 400, field);
  }
  if (/^\/images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp|avif|svg|ico)$/i.test(cleaned) && !cleaned.includes('..')) {
    return cleaned;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
      return cleaned;
    }
  } catch {
    // Fall through to error
  }
  throw new ValidationError(
    'La imagen debe ser una ruta local bajo "/images/" o una URL HTTPS válida.',
    400,
    field,
  );
}
