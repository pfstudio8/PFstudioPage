import crypto from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// RFC 6238: HMAC-SHA1, six digits, 30-second step. Require a 160-bit seed.
export function decodeTotpSecret(value) {
  if (typeof value !== 'string' || !/^[A-Z2-7]{32}$/i.test(value)) {
    throw new Error('ADMIN_TOTP_SECRET debe ser una semilla Base32 de 32 caracteres.');
  }
  let bits = 0, accumulator = 0;
  const bytes = [];
  for (const character of value.toUpperCase()) {
    accumulator = (accumulator << 5) | BASE32.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((accumulator >>> bits) & 255);
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret() {
  let bits = 0, accumulator = 0, result = '';
  for (const byte of crypto.randomBytes(20)) {
    accumulator = (accumulator << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += BASE32[(accumulator >>> bits) & 31];
    }
  }
  return result;
}

export function totpCodeAt(key, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

export function verifyTotpStep(key, code, now = Date.now()) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (step >= 0 && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(totpCodeAt(key, step)))) {
      return step;
    }
  }
  return null;
}
