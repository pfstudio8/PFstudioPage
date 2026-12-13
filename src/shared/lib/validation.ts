export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
export const PHONE_REGEX = /^[+\d][\d\s\-()]{6,20}$/;
export const CODE_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export function isValidEmailFormat(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function isValidPhoneFormat(phone: string): boolean {
  const clean = phone.trim();
  if (!clean) return true;
  return PHONE_REGEX.test(clean);
}

export function isValidCodeFormat(code: string): boolean {
  return CODE_REGEX.test(code.trim().toLowerCase());
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color.trim());
}

export function validateRequiredField(value: string, label: string, minLength = 1): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `El campo "${label}" es obligatorio.`;
  if (trimmed.length < minLength) {
    return `El campo "${label}" debe tener al menos ${minLength} caracteres.`;
  }
  return null;
}

export function validateNumberField(
  raw: string | number,
  label: string,
  { min = 0, max = 50000000, integer = false } = {},
): string | null {
  const str = String(raw).trim();
  if (!str) return `El campo "${label}" es obligatorio.`;
  const num = Number(str);
  if (!Number.isFinite(num)) return `El campo "${label}" debe ser numérico.`;
  if (integer && !Number.isInteger(num)) return `El campo "${label}" debe ser un número entero.`;
  if (num < min || num > max) return `El campo "${label}" debe estar entre ${min} y ${max}.`;
  return null;
}
