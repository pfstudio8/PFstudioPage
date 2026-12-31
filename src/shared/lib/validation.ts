const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const PHONE_REGEX = /^[+\d][\d\s\-()]{6,20}$/;
const CODE_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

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


/** Match the backend image URL policy before rendering untrusted preview input. */
export function safeImagePreviewUrl(raw: string): string {
  const fallback = '/images/product-taza.jpg';
  const value = raw.trim();
  if (!value || value.length > 300 || /[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  if (/^\/images\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:png|jpe?g|webp|avif|svg|ico)$/i.test(value) && !value.includes('..')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* invalid input */ }
  return fallback;
}
