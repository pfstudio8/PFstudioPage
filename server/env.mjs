import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

export function loadEnv(cwd = process.cwd()) {
  if (loaded) return;
  loaded = true;
  const envPath = path.resolve(cwd, '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envPath);
    } catch {
      // Ignore if .env cannot be parsed; fall back to process.env
    }
  }
}

export function getEnvConfig(overrides = {}) {
  loadEnv();
  const env = { ...process.env, ...overrides };

  const sessionSecret =
    env.SESSION_SECRET && env.SESSION_SECRET.trim().length >= 16
      ? env.SESSION_SECRET.trim()
      : 'pfstudio_fallback_secret_change_in_env_file';

  const smtpHost = (env.SMTP_HOST || '').trim();
  const smtpUser = (env.SMTP_USER || '').trim();

  return {
    appUrl: (env.APP_URL || 'http://localhost:4321').replace(/\/+$/, ''),
    port: Number(env.PORT || 4321),
    databaseUrl: (env.DATABASE_URL || '').trim(),
    databaseSsl: String(env.DATABASE_SSL || 'false').toLowerCase() === 'true',
    databasePath: env.DATABASE_PATH || './data/pfstudio.sqlite',
    sessionSecret,
    sessionTtlHours: Math.max(1, Number(env.SESSION_TTL_HOURS || 72)),
    emailVerifyTtlHours: Math.max(1, Number(env.EMAIL_VERIFY_TTL_HOURS || 24)),
    passwordResetTtlMinutes: Math.max(5, Number(env.PASSWORD_RESET_TTL_MINUTES || 30)),
    smtp: {
      enabled: Boolean(smtpHost && smtpUser),
      host: smtpHost,
      port: Number(env.SMTP_PORT || 587),
      secure: String(env.SMTP_SECURE || 'false').toLowerCase() === 'true',
      user: smtpUser,
      pass: env.SMTP_PASS || '',
      from: (env.SMTP_FROM || 'PFstudio <no-reply@pfstudio.ar>').trim(),
    },
    adminSeed: {
      name: (env.ADMIN_DEFAULT_NAME || 'Administrador PFstudio').trim(),
      email: (env.ADMIN_DEFAULT_EMAIL || 'admin@pfstudio.ar').trim().toLowerCase(),
      password: env.ADMIN_DEFAULT_PASSWORD || 'Admin123!',
    },
  };
}
