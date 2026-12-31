import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { decodeTotpSecret } from './totp.mjs';

export const SOLE_ADMIN_EMAIL = 'facundoesquivel03@gmail.com';

const INSECURE_DEFAULT_PASSWORDS = new Set(['Admin123!', 'Admin123!ChangeMe', 'Admin123!DevLocal', 'REEMPLAZAR_CON_CONTRASENA_FUERTE_UNICA']);
let loaded = false;
let ephemeralDevSecret = null;

function getEphemeralDevSecret() {
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

function parsePositiveInt(raw, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return fallback;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < min || num > max) {
    throw new Error(`Valor numérico de entorno inválido: "${raw}" (esperado entero entre ${min} y ${max}).`);
  }
  return num;
}

function loadEnv(cwd = process.cwd()) {
  if (loaded) return;
  loaded = true;
  const envPath = path.resolve(cwd, '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envPath);
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          `No se pudo cargar el archivo .env en producción: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      console.warn('[env] Advertencia: no se pudo parsear .env; se usará process.env.');
    }
  }
}

export function getEnvConfig(overrides = {}) {
  loadEnv();
  const env = { ...process.env, ...overrides };
  const isProduction = String(env.NODE_ENV || '').trim().toLowerCase() === 'production';

  const rawSecret = typeof env.SESSION_SECRET === 'string' ? env.SESSION_SECRET.trim() : '';
  let sessionSecret;
  if (isProduction && (/^reemplazar|^change.?me/i.test(rawSecret) || new Set(rawSecret).size < 8)) {
    throw new Error('SESSION_SECRET no puede ser un ejemplo ni un valor repetitivo.');
  }
  if (rawSecret.length >= 32) {
    sessionSecret = rawSecret;
  } else if (!isProduction && rawSecret.length >= 16) {
    sessionSecret = rawSecret;
  } else if (isProduction) {
    throw new Error(
      'SESSION_SECRET es obligatorio en producción y debe tener al menos 32 caracteres aleatorios.',
    );
  } else {
    sessionSecret = getEphemeralDevSecret();
  }

  const rawAdminPassword =
    typeof env.ADMIN_DEFAULT_PASSWORD === 'string' ? env.ADMIN_DEFAULT_PASSWORD : '';
  if (
    isProduction &&
    (rawAdminPassword.length < 12 || rawAdminPassword.length > 128 || INSECURE_DEFAULT_PASSWORDS.has(rawAdminPassword.trim()))
  ) {
    throw new Error(
      'ADMIN_DEFAULT_PASSWORD es obligatorio en producción y no puede usar contraseñas por defecto.',
    );
  }
  const adminPassword = rawAdminPassword || 'Admin123!DevLocal';

  const smtpHost = (env.SMTP_HOST || '').trim();
  const smtpUser = (env.SMTP_USER || '').trim();
  const rawSmtpPass = String(env.SMTP_PASS || '').trim();
  const smtpPass =
    smtpHost.toLowerCase() === 'smtp.gmail.com' ? rawSmtpPass.replace(/\s+/g, '') : rawSmtpPass;
  const rawSmtpFrom = (env.SMTP_FROM || '').trim();
  const defaultSmtpFrom = smtpUser.includes('@')
    ? `PFstudio <${smtpUser}>`
    : 'PFstudio <no-reply@pfstudio.ar>';

  let appUrl;
  try {
    const parsed = new URL(env.APP_URL || 'http://localhost:4321');
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/' || (isProduction && parsed.protocol !== 'https:')) throw new Error('invalid');
    appUrl = parsed.origin;
  } catch { throw new Error('APP_URL debe ser un origen válido, HTTPS en producción.'); }
  if (isProduction && String(env.DATABASE_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() === 'false') throw new Error('No se permite desactivar la verificación TLS de PostgreSQL en producción.');
  if (isProduction && String(env.SMTP_REQUIRE_TLS || 'true').toLowerCase() === 'false') throw new Error('SMTP requiere TLS en producción.');
  if (isProduction && String(env.NODE_TLS_REJECT_UNAUTHORIZED || '') === '0') throw new Error('No se permite desactivar la verificación TLS global en producción.');

  const totpSecret = String(env.ADMIN_TOTP_SECRET || '').trim();
  const adminTotpKey = totpSecret ? decodeTotpSecret(totpSecret) : null;
  if (String(env.ADMIN_TOTP_REQUIRED || 'false').toLowerCase() === 'true' && !adminTotpKey) {
    throw new Error('ADMIN_TOTP_REQUIRED requiere configurar ADMIN_TOTP_SECRET.');
  }
  const adminMfaTag = adminTotpKey ? crypto.createHmac('sha256', sessionSecret).update('admin-mfa-v1:').update(adminTotpKey).digest('hex') : null;

  return {
    isProduction,
    adminTotpKey,
    adminMfaTag,
    soleAdminEmail: SOLE_ADMIN_EMAIL,
    appUrl,
    port: parsePositiveInt(env.PORT, 4321, 1, 65535),
    trustProxy: String(env.TRUST_PROXY || 'false').toLowerCase() === 'true',
    trustProxyHops: parsePositiveInt(env.TRUST_PROXY_HOPS, 1, 1, 10),
    trustCloudflare: String(env.TRUST_CLOUDFLARE || 'false').toLowerCase() === 'true',
    databaseUrl: (env.DATABASE_URL || '').trim(),
    databaseSsl: String(env.DATABASE_SSL || 'false').toLowerCase() === 'true',
    databaseRejectUnauthorized:
      String(env.DATABASE_SSL_REJECT_UNAUTHORIZED || 'true').toLowerCase() !== 'false',
    databasePath: env.DATABASE_PATH || './data/pfstudio.sqlite',
    sessionSecret,
    sessionTtlHours: parsePositiveInt(env.SESSION_TTL_HOURS, 72, 1, 720),
    emailVerifyTtlHours: parsePositiveInt(env.EMAIL_VERIFY_TTL_HOURS, 24, 1, 168),
    passwordResetTtlMinutes: parsePositiveInt(env.PASSWORD_RESET_TTL_MINUTES, 30, 5, 1440),
    allowDevEmailPreview:
      !isProduction && String(env.ALLOW_DEV_EMAIL_PREVIEW || 'false').toLowerCase() === 'true',
    disableRateLimit:
      !isProduction && String(env.DISABLE_RATE_LIMIT || 'false').toLowerCase() === 'true',
    smtp: {
      enabled: Boolean(smtpHost && smtpUser && smtpPass),
      host: smtpHost,
      port: parsePositiveInt(env.SMTP_PORT, 587, 1, 65535),
      secure: String(env.SMTP_SECURE || 'false').toLowerCase() === 'true',
      requireTls: String(env.SMTP_REQUIRE_TLS || 'true').toLowerCase() !== 'false',
      user: smtpUser,
      pass: smtpPass,
      from: rawSmtpFrom || defaultSmtpFrom,
    },
    adminSeed: {
      name: (env.ADMIN_DEFAULT_NAME || 'Administrador PFstudio').trim(),
      email: SOLE_ADMIN_EMAIL,
      password: adminPassword,
    },
  };
}
