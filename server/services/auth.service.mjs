import crypto from 'node:crypto';
import {
  generateSecureToken,
  hashPassword,
  hmacSha256,
  MAX_PASSWORD_LENGTH,
  sha256,
  signValue,
  verifyPassword,
  verifySignedValue,
} from '../crypto.mjs';
import { runInTransaction } from '../db.mjs';
import {
  buildPasswordRecoveryEmail,
  buildVerificationOtpEmail,
} from '../email-templates.mjs';
import { SOLE_ADMIN_EMAIL } from '../env.mjs';
import { dispatchEmail } from '../mailer.mjs';
import {
  requireString,
  validateEmailAddress,
  validateOptionalPhone,
  validatePasswordConfirmation,
  validatePasswordPolicy,
  ValidationError,
} from '../validation.mjs';
import { recordUserAuditEvent } from './audit.service.mjs';
import { isSoleAdminEmail } from './rbac.service.mjs';

export const SESSION_COOKIE_NAME = 'pfstudio_sid';
const MAX_OTP_FAILED_ATTEMPTS = 5;
// Constant dummy scrypt hash (16-byte salt + 64-byte key) to equalize login timing for non-existent emails
const DUMMY_PASSWORD_HASH =
  'scrypt$000102030405060708090a0b0c0d0e0f$000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f';

async function buildUserSessionDTO(db, userRow) {
  // Defense-in-depth at the last decision point: only the sole admin holds panel modules;
  // regular customers are not a panel role and always receive zero panel modules.
  const isAuthorizedAdmin =
    userRow.perfil_codigo === 'admin' && isSoleAdminEmail(userRow.email);

  const safeModules = isAuthorizedAdmin
    ? await db.all(
        `SELECT m.id, m.codigo, m.nombre, m.descripcion, m.ruta, m.icono, m.orden
         FROM modulos m
         INNER JOIN perfil_modulos pm ON pm.modulo_id = m.id
         WHERE pm.perfil_id = ? AND m.activo = TRUE
         ORDER BY m.orden ASC, m.id ASC`,
        [userRow.perfil_id],
      )
    : [];

  return {
    id: userRow.id,
    nombre: userRow.nombre,
    email: userRow.email,
    whatsapp: userRow.whatsapp || undefined,
    emailVerificado: Boolean(userRow.email_verificado),
    perfil: {
      id: userRow.perfil_id,
      codigo: isAuthorizedAdmin ? 'admin' : 'cliente',
      nombre: userRow.perfil_nombre,
    },
    modulos: safeModules.map((m) => ({
      id: m.id,
      codigo: m.codigo,
      nombre: m.nombre,
      descripcion: m.descripcion,
      ruta: m.ruta,
      icono: m.icono,
      orden: m.orden,
    })),
  };
}

function futureUtcTimestamp(db, minutesFromNow) {
  const d = new Date(Date.now() + minutesFromNow * 60 * 1000);
  if (db.engine === 'postgresql') {
    return d.toISOString();
  }
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function isTimestampExpired(rawValue) {
  if (!rawValue) return true;
  if (rawValue instanceof Date) {
    return rawValue.getTime() <= Date.now();
  }
  const str = String(rawValue);
  const iso = str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
  return new Date(iso).getTime() <= Date.now();
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashVerificationOtp(email, code, config = null) {
  const payload = `otp:${String(email).trim().toLowerCase()}:${String(code).trim()}`;
  return config?.sessionSecret ? hmacSha256(payload, config.sessionSecret) : sha256(payload);
}

async function pruneExpiredAuthRecords(db) {
  try {
    await db.run(
      "DELETE FROM sesiones WHERE revoked_at IS NOT NULL OR expires_at <= datetime('now')",
    );
    await db.run(
      "DELETE FROM email_tokens WHERE used_at IS NOT NULL OR expires_at <= datetime('now')",
    );
  } catch {
    // Opportunistic cleanup should never fail the primary request
  }
}

export async function registerUser(db, config, payload) {
  const nombre = requireString(payload?.name ?? payload?.nombre, 'Nombre', {
    min: 2,
    max: 120,
    field: 'name',
  });
  const email = validateEmailAddress(payload?.email, 'email');
  const whatsapp = validateOptionalPhone(payload?.whatsapp, 'whatsapp');
  const password = validatePasswordPolicy(payload?.password, 'password');
  validatePasswordConfirmation(password, payload?.confirmPassword);

  const existing = await db.get('SELECT id FROM usuarios WHERE lower(email) = ?', [email]);
  if (existing) {
    throw new ValidationError(
      'Ya existe una cuenta registrada con ese email. Probá iniciar sesión o recuperar tu clave.',
      409,
      'email',
    );
  }

  const clientProfile = await db.get(
    "SELECT id, codigo, nombre FROM perfiles WHERE codigo = 'cliente' AND activo = TRUE AND deleted_at IS NULL",
  );
  if (!clientProfile) {
    throw new ValidationError('No está disponible el perfil por defecto para nuevos registros.', 500);
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const otpCode = generateSixDigitOtp();
  const otpHash = hashVerificationOtp(email, otpCode, config);
  const expiresAt = futureUtcTimestamp(db, config.emailVerifyTtlHours * 60);
  const passwordHash = await hashPassword(password);

  const userId = await runInTransaction(db, async (tx) => {
    const info = await tx.run(
      `INSERT INTO usuarios (nombre, email, whatsapp, password_hash, perfil_id, email_verificado, activo)
       VALUES (?, ?, ?, ?, ?, FALSE, TRUE)`,
      [nombre, email, whatsapp, passwordHash, clientProfile.id],
    );

    const newId = Number(info.lastInsertRowid);
    await tx.run(
      `INSERT INTO email_tokens (usuario_id, tipo, token_hash, expires_at)
       VALUES (?, 'verificacion', ?, ?)`,
      [newId, tokenHash, expiresAt],
    );
    await tx.run(
      `INSERT INTO email_tokens (usuario_id, tipo, token_hash, expires_at)
       VALUES (?, 'verificacion', ?, ?)`,
      [newId, otpHash, expiresAt],
    );

    return newId;
  });

  const verifyUrl = `${config.appUrl}/verificar-email?token=${encodeURIComponent(rawToken)}`;
  const verifyEmail = buildVerificationOtpEmail({
    nombre,
    otpCode,
    ttlHours: config.emailVerifyTtlHours,
    isResend: false,
  });
  const emailDeliveryRaw = await dispatchEmail(db, config, {
    to: email,
    ...verifyEmail,
    actionUrl: verifyUrl,
    tipo: 'verificacion',
  });

  const canExposePreview =
    Boolean(config.allowDevEmailPreview) && !config.isProduction && !config.smtp.enabled;

  const emailDelivery = {
    ...emailDeliveryRaw,
    previewCode: canExposePreview ? otpCode : null,
  };

  await recordUserAuditEvent(db, {
    usuarioId: userId,
    usuarioNombre: nombre,
    usuarioEmail: email,
    evento: 'REGISTRO',
    detalle: 'Nueva cuenta creada. Código OTP enviado para verificar el correo.',
  });

  return {
    userId,
    nombre,
    email,
    verificationRequired: true,
    emailDelivery,
  };
}

async function createSessionForUserRow(db, config, userRow, meta = {}) {
  if (!userRow || !userRow.activo || userRow.deleted_at || !userRow.perfil_activo) {
    return null;
  }
  if (userRow.perfil_codigo === 'admin' && !isSoleAdminEmail(userRow.email)) {
    return null;
  }

  if (meta.previousSessionCookie) {
    await logoutByCookie(db, config, meta.previousSessionCookie);
  }

  const rememberMe = meta.rememberMe !== false;
  const rawSessionToken = generateSecureToken(32);
  const tokenHash = sha256(rawSessionToken);
  const ttlHours = rememberMe ? config.sessionTtlHours : Math.min(8, config.sessionTtlHours);
  const expiresAt = futureUtcTimestamp(db, ttlHours * 60);
  const safeUserAgent = meta.userAgent ? String(meta.userAgent).slice(0, 256) : null;

  await db.run(
    `INSERT INTO sesiones (token_hash, usuario_id, ip, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [tokenHash, userRow.id, meta.ip ? String(meta.ip).slice(0, 64) : null, safeUserAgent, expiresAt],
  );

  await pruneExpiredAuthRecords(db);

  await recordUserAuditEvent(db, {
    usuarioId: userRow.id,
    usuarioNombre: userRow.nombre,
    usuarioEmail: userRow.email,
    evento: 'LOGIN_EXITOSO',
    detalle: `Inicio de sesión exitoso como ${userRow.perfil_nombre}.`,
    ip: meta.ip || null,
  });

  const userDto = await buildUserSessionDTO(db, userRow);
  const signedCookie = signValue(rawSessionToken, config.sessionSecret);

  return {
    user: userDto,
    signedCookie,
    maxAgeSeconds: ttlHours * 3600,
  };
}

async function createSessionByUserId(db, config, userId, meta = {}) {
  if (!config?.sessionSecret) return null;
  const userRow = await db.get(
    `SELECT u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
            u.activo, u.deleted_at, p.codigo AS perfil_codigo, p.nombre AS perfil_nombre, p.activo AS perfil_activo
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE u.id = ?`,
    [userId],
  );
  return createSessionForUserRow(db, config, userRow, meta);
}

export async function verifyEmailToken(db, rawToken, config = null, meta = {}) {
  const token = requireString(rawToken, 'Token de verificación', { min: 16, max: 200, field: 'token' });
  // Prevent probing OTP hashes via the link-token endpoint
  if (token.startsWith('otp:')) {
    throw new ValidationError('El enlace de verificación no es válido.', 400, 'token');
  }
  const tokenHash = sha256(token);

  const verified = await runInTransaction(db, async (tx) => {
    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, u.email, u.nombre, u.activo, u.deleted_at, u.email_verificado
       FROM email_tokens et
       INNER JOIN usuarios u ON u.id = et.usuario_id
       WHERE et.token_hash = ? AND et.tipo = 'verificacion'`,
      [tokenHash],
    );

    if (!row) {
      throw new ValidationError('El enlace de verificación no es válido.', 400, 'token');
    }
    if (row.used_at || row.email_verificado) {
      throw new ValidationError('Este enlace de verificación ya fue utilizado.', 400, 'token');
    }
    if (!row.activo || row.deleted_at) {
      throw new ValidationError('La cuenta asociada está inactiva.', 403, 'token');
    }
    if (isTimestampExpired(row.expires_at)) {
      throw new ValidationError('El enlace de verificación venció. Solicitá uno nuevo.', 400, 'token');
    }

    const consumed = await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL",
      [row.id],
    );
    if (consumed.changes !== 1) {
      throw new ValidationError('Este enlace de verificación ya fue utilizado.', 400, 'token');
    }

    await tx.run(
      "UPDATE usuarios SET email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [row.usuario_id],
    );
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
      [row.usuario_id],
    );

    return { userId: row.usuario_id, email: row.email, nombre: row.nombre, verified: true };
  });

  await recordUserAuditEvent(db, {
    usuarioId: verified.userId,
    usuarioNombre: verified.nombre,
    usuarioEmail: verified.email,
    evento: 'VERIFICACION_EMAIL',
    detalle: 'Correo electrónico confirmado mediante enlace de verificación.',
    ip: meta.ip || null,
  });

  const session = await createSessionByUserId(db, config, verified.userId, meta);
  return {
    email: verified.email,
    nombre: verified.nombre,
    verified: true,
    ...(session || {}),
  };
}

export async function verifyEmailOtp(db, rawEmail, rawCode, config = null, meta = {}) {
  const email = validateEmailAddress(rawEmail, 'email');
  const code = requireString(rawCode, 'Código de verificación', { min: 6, max: 6, field: 'code' });
  if (!/^\d{6}$/.test(code)) {
    throw new ValidationError('El código debe tener exactamente 6 dígitos numéricos.', 400, 'code');
  }
  const otpHash = hashVerificationOtp(email, code, config);

  const txOutcome = await runInTransaction(db, async (tx) => {
    const user = await tx.get(
      'SELECT id, email, nombre, activo, deleted_at, email_verificado FROM usuarios WHERE lower(email) = ?',
      [email],
    );

    if (!user || !user.activo || user.deleted_at) {
      return {
        ok: false,
        status: 400,
        error: 'El código ingresado es incorrecto. Revisá tu correo e intentá nuevamente.',
      };
    }

    if (user.email_verificado) {
      return {
        ok: false,
        status: 400,
        error: 'Este código de verificación ya fue utilizado.',
      };
    }

    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, et.failed_attempts
       FROM email_tokens et
       WHERE et.token_hash = ? AND et.tipo = 'verificacion' AND et.usuario_id = ?`,
      [otpHash, user.id],
    );

    if (!row) {
      // Increment failed_attempts across active verification tokens for this user (committed on return)
      await tx.run(
        `UPDATE email_tokens
         SET failed_attempts = failed_attempts + 1
         WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL`,
        [user.id],
      );
      const maxAttemptsRow = await tx.get(
        `SELECT MAX(failed_attempts) AS max_att
         FROM email_tokens
         WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL`,
        [user.id],
      );
      if (Number(maxAttemptsRow?.max_att || 0) >= MAX_OTP_FAILED_ATTEMPTS) {
        await tx.run(
          "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
          [user.id],
        );
        return {
          ok: false,
          status: 429,
          error: 'Demasiados intentos incorrectos. El código fue invalidado; solicitá uno nuevo.',
        };
      }
      return {
        ok: false,
        status: 400,
        error: 'El código ingresado es incorrecto. Revisá tu correo e intentá nuevamente.',
      };
    }

    if (row.used_at) {
      return {
        ok: false,
        status: 400,
        error: 'Este código de verificación ya fue utilizado.',
      };
    }
    if (Number(row.failed_attempts || 0) >= MAX_OTP_FAILED_ATTEMPTS) {
      await tx.run(
        "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
        [user.id],
      );
      return {
        ok: false,
        status: 429,
        error: 'Demasiados intentos incorrectos. El código fue invalidado; solicitá uno nuevo.',
      };
    }
    if (isTimestampExpired(row.expires_at)) {
      return {
        ok: false,
        status: 400,
        error: 'El código de verificación venció. Solicitá uno nuevo.',
      };
    }

    const consumed = await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL",
      [row.id],
    );
    if (consumed.changes !== 1) {
      return {
        ok: false,
        status: 400,
        error: 'Este código de verificación ya fue utilizado.',
      };
    }

    await tx.run(
      "UPDATE usuarios SET email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [user.id],
    );
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
      [user.id],
    );

    return { ok: true, data: { userId: user.id, email: user.email, nombre: user.nombre, verified: true } };
  });

  if (!txOutcome.ok) {
    if (txOutcome.status === 429) {
      await recordUserAuditEvent(db, {
        usuarioEmail: email,
        evento: 'ALERTA_VERIFICACION',
        detalle: 'Código OTP invalidado tras alcanzar el máximo de intentos fallidos.',
        ip: meta.ip || null,
      });
    }
    throw new ValidationError(txOutcome.error, txOutcome.status, 'code');
  }

  await recordUserAuditEvent(db, {
    usuarioId: txOutcome.data.userId,
    usuarioNombre: txOutcome.data.nombre,
    usuarioEmail: txOutcome.data.email,
    evento: 'VERIFICACION_EMAIL',
    detalle: 'Correo electrónico verificado con código OTP de 6 dígitos.',
    ip: meta.ip || null,
  });

  const session = await createSessionByUserId(db, config, txOutcome.data.userId, meta);
  return {
    email: txOutcome.data.email,
    nombre: txOutcome.data.nombre,
    verified: true,
    ...(session || {}),
  };
}

export async function resendVerificationEmail(db, config, rawEmail) {
  const email = validateEmailAddress(rawEmail, 'email');
  const user = await db.get(
    'SELECT id, nombre, email, email_verificado, activo FROM usuarios WHERE lower(email) = ?',
    [email],
  );

  if (!user || !user.activo) {
    throw new ValidationError('No encontramos una cuenta activa con ese email.', 404, 'email');
  }
  if (user.email_verificado) {
    throw new ValidationError('Ese email ya se encuentra verificado. Podés iniciar sesión.', 400, 'email');
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const otpCode = generateSixDigitOtp();
  const otpHash = hashVerificationOtp(user.email, otpCode, config);
  const expiresAt = futureUtcTimestamp(db, config.emailVerifyTtlHours * 60);

  await runInTransaction(db, async (tx) => {
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
      [user.id],
    );
    await tx.run(
      `INSERT INTO email_tokens (usuario_id, tipo, token_hash, expires_at)
       VALUES (?, 'verificacion', ?, ?)`,
      [user.id, tokenHash, expiresAt],
    );
    await tx.run(
      `INSERT INTO email_tokens (usuario_id, tipo, token_hash, expires_at)
       VALUES (?, 'verificacion', ?, ?)`,
      [user.id, otpHash, expiresAt],
    );
  });

  const verifyUrl = `${config.appUrl}/verificar-email?token=${encodeURIComponent(rawToken)}`;
  const resendEmail = buildVerificationOtpEmail({
    nombre: user.nombre,
    otpCode,
    ttlHours: config.emailVerifyTtlHours,
    isResend: true,
  });
  const emailDeliveryRaw = await dispatchEmail(db, config, {
    to: user.email,
    ...resendEmail,
    actionUrl: verifyUrl,
    tipo: 'verificacion',
  });

  const canExposePreview =
    Boolean(config.allowDevEmailPreview) && !config.isProduction && !config.smtp.enabled;

  const emailDelivery = {
    ...emailDeliveryRaw,
    previewCode: canExposePreview ? otpCode : null,
  };

  return { sent: true, emailDelivery };
}

export async function loginUser(db, config, payload, meta = {}) {
  const email = validateEmailAddress(payload?.email, 'email');
  const password = requireString(payload?.password, 'Contraseña', {
    min: 1,
    max: MAX_PASSWORD_LENGTH,
    field: 'password',
  });
  const rememberMe = payload?.rememberMe !== false;

  const userRow = await db.get(
    `SELECT u.id, u.nombre, u.email, u.whatsapp, u.password_hash, u.perfil_id, u.email_verificado,
            u.activo, u.deleted_at, p.codigo AS perfil_codigo, p.nombre AS perfil_nombre, p.activo AS perfil_activo
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE lower(u.email) = ?`,
    [email],
  );

  if (!userRow) {
    // Run a dummy scrypt verification to prevent timing-based email enumeration
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    throw new ValidationError('No existe una cuenta registrada con ese email.', 401, 'email');
  }

  if (!userRow.activo || userRow.deleted_at) {
    throw new ValidationError(
      'Esta cuenta fue dada de baja. Comunicate con el administrador.',
      403,
      'email',
    );
  }

  if (!userRow.perfil_activo) {
    throw new ValidationError(
      'El perfil asignado a tu cuenta se encuentra inactivo.',
      403,
      'email',
    );
  }

  // Enforce single-admin identity invariant at authentication boundary
  if (userRow.perfil_codigo === 'admin' && !isSoleAdminEmail(userRow.email)) {
    throw new ValidationError(
      `Acceso denegado: solo ${SOLE_ADMIN_EMAIL} puede autenticarse como Administrador.`,
      403,
      'email',
    );
  }

  if (!(await verifyPassword(password, userRow.password_hash))) {
    await recordUserAuditEvent(db, {
      usuarioId: userRow.id,
      usuarioNombre: userRow.nombre,
      usuarioEmail: userRow.email,
      evento: 'LOGIN_FALLIDO',
      detalle: 'Intento de inicio de sesión rechazado por contraseña incorrecta.',
      ip: meta.ip || null,
    });
    throw new ValidationError(
      'La contraseña ingresada es inválida. Verificá mayúsculas y caracteres especiales.',
      401,
      'password',
    );
  }

  if (!userRow.email_verificado) {
    await recordUserAuditEvent(db, {
      usuarioId: userRow.id,
      usuarioNombre: userRow.nombre,
      usuarioEmail: userRow.email,
      evento: 'LOGIN_FALLIDO',
      detalle: 'Intento de acceso bloqueado porque el correo todavía no fue verificado.',
      ip: meta.ip || null,
    });
    const err = new ValidationError(
      'Tu email todavía no fue verificado. Revisá tu correo o reenviá el enlace de verificación.',
      403,
      'email',
    );
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }

  return createSessionForUserRow(db, config, userRow, { ...meta, rememberMe });
}

export async function getSessionByCookie(db, config, signedCookie) {
  if (!signedCookie) return null;
  const rawToken = verifySignedValue(signedCookie, config.sessionSecret);
  if (!rawToken) return null;

  const tokenHash = sha256(rawToken);
  const row = await db.get(
    `SELECT s.id AS session_id, s.expires_at,
            u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
            p.codigo AS perfil_codigo, p.nombre AS perfil_nombre
     FROM sesiones s
     INNER JOIN usuarios u ON u.id = s.usuario_id
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > datetime('now')
       AND u.activo = TRUE
       AND u.email_verificado = TRUE
       AND u.deleted_at IS NULL
       AND p.activo = TRUE`,
    [tokenHash],
  );

  if (!row) return null;

  // Enforce single-admin email allowlist on every authenticated request
  if (row.perfil_codigo === 'admin' && !isSoleAdminEmail(row.email)) {
    return null;
  }

  return {
    sessionId: row.session_id,
    expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : row.expires_at,
    user: await buildUserSessionDTO(db, row),
  };
}

export async function logoutByCookie(db, config, signedCookie) {
  if (!signedCookie) return;
  const rawToken = verifySignedValue(signedCookie, config.sessionSecret);
  if (!rawToken) return;
  const tokenHash = sha256(rawToken);
  const existingSession = await db.get(
    `SELECT s.usuario_id, s.ip, u.nombre, u.email
     FROM sesiones s
     INNER JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL`,
    [tokenHash],
  );
  await db.run("UPDATE sesiones SET revoked_at = datetime('now') WHERE token_hash = ?", [tokenHash]);
  if (existingSession) {
    await recordUserAuditEvent(db, {
      usuarioId: existingSession.usuario_id,
      usuarioNombre: existingSession.nombre,
      usuarioEmail: existingSession.email,
      evento: 'LOGOUT',
      detalle: 'El usuario cerró su sesión activa.',
      ip: existingSession.ip || null,
    });
  }
}

export async function requestPasswordRecovery(db, config, rawEmail) {
  const email = validateEmailAddress(rawEmail, 'email');
  const uniformMessage =
    'Si el correo está registrado y activo, te enviamos un enlace para restablecer tu contraseña.';

  const user = await db.get(
    'SELECT id, nombre, email, activo, deleted_at FROM usuarios WHERE lower(email) = ?',
    [email],
  );

  if (!user || !user.activo || user.deleted_at) {
    return {
      sent: true,
      message: uniformMessage,
      emailDelivery: null,
    };
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const expiresAt = futureUtcTimestamp(db, config.passwordResetTtlMinutes);

  await runInTransaction(db, async (tx) => {
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'recuperacion' AND used_at IS NULL",
      [user.id],
    );
    await tx.run(
      `INSERT INTO email_tokens (usuario_id, tipo, token_hash, expires_at)
       VALUES (?, 'recuperacion', ?, ?)`,
      [user.id, tokenHash, expiresAt],
    );
  });

  const resetUrl = `${config.appUrl}/recuperar-clave?token=${encodeURIComponent(rawToken)}`;
  const recoveryEmail = buildPasswordRecoveryEmail({
    nombre: user.nombre,
    resetUrl,
    ttlMinutes: config.passwordResetTtlMinutes,
  });
  const emailDelivery = await dispatchEmail(db, config, {
    to: user.email,
    ...recoveryEmail,
    actionUrl: resetUrl,
    tipo: 'recuperacion',
  });

  await recordUserAuditEvent(db, {
    usuarioId: user.id,
    usuarioNombre: user.nombre,
    usuarioEmail: user.email,
    evento: 'SOLICITUD_RECUPERACION',
    detalle: 'Se solicitó un enlace de recuperación de contraseña por correo.',
  });

  await pruneExpiredAuthRecords(db);

  const canExposePreview =
    Boolean(config.allowDevEmailPreview) && !config.isProduction && emailDelivery.estado === 'simulado_local';

  return {
    sent: true,
    message: uniformMessage,
    emailDelivery: canExposePreview ? emailDelivery : null,
  };
}

export async function checkResetToken(db, rawToken) {
  const token = requireString(rawToken, 'Token', { min: 16, max: 200, field: 'token' });
  const tokenHash = sha256(token);
  const row = await db.get(
    `SELECT et.id, et.expires_at, et.used_at, u.email, u.nombre, u.activo, u.deleted_at
     FROM email_tokens et
     INNER JOIN usuarios u ON u.id = et.usuario_id
     WHERE et.token_hash = ? AND et.tipo = 'recuperacion'`,
    [tokenHash],
  );

  if (!row || row.used_at || !row.activo || row.deleted_at) {
    throw new ValidationError('El enlace de recuperación es inválido o ya fue utilizado.', 400, 'token');
  }
  if (isTimestampExpired(row.expires_at)) {
    throw new ValidationError('El enlace de recuperación venció. Solicitá uno nuevo.', 400, 'token');
  }

  return { valid: true, email: row.email, nombre: row.nombre };
}

export async function resetPasswordWithToken(db, payload) {
  const token = requireString(payload?.token, 'Token', { min: 16, max: 200, field: 'token' });
  const password = validatePasswordPolicy(payload?.password, 'password');
  validatePasswordConfirmation(password, payload?.confirmPassword);
  const tokenHash = sha256(token);
  const newHash = await hashPassword(password);

  const outcome = await runInTransaction(db, async (tx) => {
    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, u.email, u.nombre, u.activo, u.deleted_at
       FROM email_tokens et
       INNER JOIN usuarios u ON u.id = et.usuario_id
       WHERE et.token_hash = ? AND et.tipo = 'recuperacion'`,
      [tokenHash],
    );

    if (!row || row.used_at || !row.activo || row.deleted_at) {
      throw new ValidationError('El enlace de recuperación es inválido o ya fue utilizado.', 400, 'token');
    }
    if (isTimestampExpired(row.expires_at)) {
      throw new ValidationError('El enlace de recuperación venció. Solicitá uno nuevo.', 400, 'token');
    }

    const consumed = await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE id = ? AND used_at IS NULL",
      [row.id],
    );
    if (consumed.changes !== 1) {
      throw new ValidationError('El enlace de recuperación es inválido o ya fue utilizado.', 400, 'token');
    }

    await tx.run(
      "UPDATE usuarios SET password_hash = ?, email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [newHash, row.usuario_id],
    );
    // Invalidate all remaining unused verification & recovery tokens so old links/OTPs cannot mint sessions post-reset
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND used_at IS NULL",
      [row.usuario_id],
    );
    await tx.run(
      "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
      [row.usuario_id],
    );

    return { reset: true, email: row.email, nombre: row.nombre, userId: row.usuario_id };
  });

  await recordUserAuditEvent(db, {
    usuarioId: outcome.userId,
    usuarioNombre: outcome.nombre,
    usuarioEmail: outcome.email,
    evento: 'CAMBIO_CLAVE',
    detalle: 'Contraseña restablecida mediante enlace seguro; sesiones previas revocadas.',
  });

  return { reset: true, email: outcome.email };
}

export async function updateOwnProfile(db, session, payload) {
  if (!session?.user?.id) {
    throw new ValidationError('Debés iniciar sesión para actualizar tu perfil.', 401);
  }

  const nombre = requireString(payload?.name ?? payload?.nombre, 'Nombre', {
    min: 2,
    max: 120,
    field: 'name',
  });
  const whatsapp = validateOptionalPhone(payload?.whatsapp ?? '', 'whatsapp');

  const wantsPasswordChange = Boolean(
    payload?.currentPassword || payload?.newPassword || payload?.confirmPassword,
  );
  let nextPasswordHash = null;

  if (wantsPasswordChange) {
    const currentPassword =
      typeof payload?.currentPassword === 'string' ? payload.currentPassword : '';
    if (!currentPassword) {
      throw new ValidationError(
        'Ingresá tu contraseña actual para poder cambiarla.',
        400,
        'currentPassword',
      );
    }
    if (currentPassword.length > MAX_PASSWORD_LENGTH) {
      throw new ValidationError('La contraseña actual no es correcta.', 400, 'currentPassword');
    }

    const newPassword = validatePasswordPolicy(payload?.newPassword, 'newPassword');
    validatePasswordConfirmation(newPassword, payload?.confirmPassword);

    const existing = await db.get(
      'SELECT password_hash FROM usuarios WHERE id = ? AND activo = TRUE AND deleted_at IS NULL',
      [session.user.id],
    );
    if (!existing) {
      throw new ValidationError('Usuario no encontrado.', 404);
    }
    if (!(await verifyPassword(currentPassword, existing.password_hash))) {
      throw new ValidationError('La contraseña actual no es correcta.', 400, 'currentPassword');
    }
    nextPasswordHash = await hashPassword(newPassword);
  }

  await runInTransaction(db, async (tx) => {
    if (nextPasswordHash) {
      await tx.run(
        "UPDATE usuarios SET nombre = ?, whatsapp = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?",
        [nombre, whatsapp, nextPasswordHash, session.user.id],
      );
      // Revoke other active sessions after a password change while keeping the current session alive
      if (session.sessionId) {
        await tx.run(
          "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND id != ? AND revoked_at IS NULL",
          [session.user.id, session.sessionId],
        );
      }
    } else {
      await tx.run(
        "UPDATE usuarios SET nombre = ?, whatsapp = ?, updated_at = datetime('now') WHERE id = ?",
        [nombre, whatsapp, session.user.id],
      );
    }
  });

  const updatedRow = await db.get(
    `SELECT u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
            p.codigo AS perfil_codigo, p.nombre AS perfil_nombre
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE u.id = ? AND u.activo = TRUE AND u.deleted_at IS NULL`,
    [session.user.id],
  );
  if (!updatedRow) {
    throw new ValidationError('Usuario no encontrado.', 404);
  }

  if (nextPasswordHash) {
    await recordUserAuditEvent(db, {
      usuarioId: updatedRow.id,
      usuarioNombre: updatedRow.nombre,
      usuarioEmail: updatedRow.email,
      evento: 'CAMBIO_CLAVE',
      detalle: 'El usuario actualizó su contraseña desde Mi perfil; otras sesiones revocadas.',
    });
  } else {
    await recordUserAuditEvent(db, {
      usuarioId: updatedRow.id,
      usuarioNombre: updatedRow.nombre,
      usuarioEmail: updatedRow.email,
      evento: 'PERFIL_ACTUALIZADO',
      detalle: 'El usuario actualizó sus datos personales desde Mi perfil.',
    });
  }

  return {
    user: await buildUserSessionDTO(db, updatedRow),
    passwordChanged: Boolean(nextPasswordHash),
  };
}
