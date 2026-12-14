type PasswordCheckId = 'length' | 'case' | 'special';

interface PasswordCheck {
  id: PasswordCheckId;
  label: string;
  met: boolean;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: PasswordCheck[];
  isValid: boolean;
}

const UPPERCASE_RE = /[A-Z]/;
const LOWERCASE_RE = /[a-z]/;
const DIGIT_RE = /\d/;
const SPECIAL_CHAR_RE = /[^A-Za-z0-9\s]/;

export function evaluatePassword(password: string): PasswordStrength {
  const hasMinLength = password.length >= 8;
  const hasMixedCase = UPPERCASE_RE.test(password) && LOWERCASE_RE.test(password);
  const hasSpecialChar = SPECIAL_CHAR_RE.test(password);

  const checks: PasswordCheck[] = [
    {
      id: 'length',
      label: 'Al menos 8 caracteres',
      met: hasMinLength,
    },
    {
      id: 'case',
      label: 'Al menos 1 mayúscula y 1 minúscula',
      met: hasMixedCase,
    },
    {
      id: 'special',
      label: 'Al menos 1 carácter especial (ej: . @ / ! #)',
      met: hasSpecialChar,
    },
  ];

  const metCount = checks.filter((c) => c.met).length;

  if (password.length === 0) {
    return {
      score: 0,
      label: '',
      checks,
      isValid: false,
    };
  }

  if (metCount <= 1) {
    return {
      score: 1,
      label: 'Débil',
      checks,
      isValid: false,
    };
  }

  if (metCount === 2) {
    return {
      score: 2,
      label: 'Media',
      checks,
      isValid: false,
    };
  }

  const hasExtraStrength = DIGIT_RE.test(password) || password.length >= 12;
  if (hasExtraStrength) {
    return {
      score: 4,
      label: 'Muy fuerte',
      checks,
      isValid: true,
    };
  }

  return {
    score: 3,
    label: 'Buena',
    checks,
    isValid: true,
  };
}

function getRandomIndex(max: number): number {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Web Crypto API no disponible para generar contraseñas seguras.');
  }
  const maxUint32 = 0x100000000;
  const limit = maxUint32 - (maxUint32 % max);
  const arr = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(arr);
    if (arr[0] < limit) {
      return arr[0] % max;
    }
  }
}

export function generateSecurePassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const specials = '@.#!/*';
  const all = upper + lower + digits + specials;

  const chars = [
    upper[getRandomIndex(upper.length)],
    lower[getRandomIndex(lower.length)],
    digits[getRandomIndex(digits.length)],
    specials[getRandomIndex(specials.length)],
  ];

  while (chars.length < length) {
    chars.push(all[getRandomIndex(all.length)]);
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
