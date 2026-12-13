import crypto from 'node:crypto';
import {
  generateSecureToken,
  hashPassword,
  sha256,
  signValue,
  verifyPassword,
  verifySignedValue,
} from '../crypto.mjs';
import { runInTransaction } from '../db.mjs';
import { dispatchEmail } from '../mailer.mjs';
import {
  requireString,
  validateEmailAddress,
  validateOptionalPhone,
  validatePasswordConfirmation,
  validatePasswordPolicy,
  ValidationError,
} from '../validation.mjs';

export const SESSION_COOKIE_NAME = 'pfstudio_sid';

export async function buildUserSessionDTO(db, userRow) {
  const modules = await db.all(
    `SELECT m.id, m.codigo, m.nombre, m.descripcion, m.ruta, m.icono, m.orden
     FROM modulos m
     INNER JOIN perfil_modulos pm ON pm.modulo_id = m.id
     WHERE pm.perfil_id = ? AND m.activo = TRUE
     ORDER BY m.orden ASC, m.id ASC`,
    [userRow.perfil_id],
  );

  return {
    id: userRow.id,
    nombre: userRow.nombre,
    email: userRow.email,
    whatsapp: userRow.whatsapp || undefined,
    emailVerificado: Boolean(userRow.email_verificado),
    perfil: {
      id: userRow.perfil_id,
      codigo: userRow.perfil_codigo,
      nombre: userRow.perfil_nombre,
    },
    modulos: modules.map((m) => ({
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

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashVerificationOtp(email, code) {
  return sha256(`otp:${String(email).trim().toLowerCase()}:${String(code).trim()}`);
}

export async function registerUser(db, config, payload) {
  const nombre = requireString(payload?.name ?? payload?.nombre, 'Nombre', { min: 2, max: 120, field: 'name' });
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
    "SELECT id, codigo, nombre FROM perfiles WHERE codigo = 'cliente' AND activo = TRUE",
  );
  if (!clientProfile) {
    throw new ValidationError('No está disponible el perfil por defecto para nuevos registros.', 500);
  }

  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const otpCode = generateSixDigitOtp();
  const otpHash = hashVerificationOtp(email, otpCode);
  const expiresAt = futureUtcTimestamp(db, config.emailVerifyTtlHours * 60);
  const passwordHash = hashPassword(password);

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
  const emailDeliveryRaw = await dispatchEmail(db, config, {
    to: email,
    subject: `Tu código de verificación es ${otpCode} — PFstudio`,
    text: `Hola ${nombre},\n\nGracias por registrarte en PFstudio.\n\nTu código de verificación de 6 dígitos es: ${otpCode}\n\nTambién podés confirmar tu correo electrónico directamente en este enlace (vence en ${config.emailVerifyTtlHours} horas):\n${verifyUrl}\n\nSi no creaste esta cuenta, podés ignorar este mensaje.`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #E0BEC6;border-radius:16px;background:#FFF8F8">
      <h2 style="color:#8D004A;margin:0 0 12px">¡Bienvenida/o a PFstudio, ${escapeHtml(nombre)}!</h2>
      <p style="color:#26181C;line-height:1.5">Ingresá este código de 6 dígitos para confirmar tu correo electrónico:</p>
      <div style="margin:20px 0;padding:16px;border-radius:12px;background:#FFE8ED;text-align:center;font-size:28px;font-weight:700;letter-spacing:0.25em;color:#8D004A">${otpCode}</div>
      <p style="color:#594047;line-height:1.5">O hacé clic en el botón para verificarlo en un paso:</p>
      <p style="margin:20px 0"><a href="${verifyUrl}" style="background:#8D004A;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Verificar mi correo</a></p>
      <p style="font-size:12px;color:#594047">Este código vence en ${config.emailVerifyTtlHours} horas.</p>
    </div>`,
    actionUrl: verifyUrl,
    tipo: 'verificacion',
  });

  const emailDelivery = {
    ...emailDeliveryRaw,
    previewCode: config.smtp.enabled ? null : otpCode,
  };

  return {
    userId,
    nombre,
    email,
    verificationRequired: true,
    emailDelivery,
  };
}

export async function verifyEmailToken(db, rawToken) {
  const token = requireString(rawToken, 'Token de verificación', { min: 16, max: 200, field: 'token' });
  const tokenHash = sha256(token);

  return runInTransaction(db, async (tx) => {
    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, u.email, u.nombre, u.activo
       FROM email_tokens et
       INNER JOIN usuarios u ON u.id = et.usuario_id
       WHERE et.token_hash = ? AND et.tipo = 'verificacion'`,
      [tokenHash],
    );

    if (!row) {
      throw new ValidationError('El enlace de verificación no es válido.', 400, 'token');
    }
    if (row.used_at) {
      throw new ValidationError('Este enlace de verificación ya fue utilizado.', 400, 'token');
    }
    if (!row.activo) {
      throw new ValidationError('La cuenta asociada está inactiva.', 403, 'token');
    }
    if (isTimestampExpired(row.expires_at)) {
      throw new ValidationError('El enlace de verificación venció. Solicitá uno nuevo.', 400, 'token');
    }

    await tx.run(
      "UPDATE usuarios SET email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [row.usuario_id],
    );
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
      [row.usuario_id],
    );

    return { email: row.email, nombre: row.nombre, verified: true };
  });
}

export async function verifyEmailOtp(db, rawEmail, rawCode) {
  const email = validateEmailAddress(rawEmail, 'email');
  const code = requireString(rawCode, 'Código de verificación', { min: 6, max: 6, field: 'code' });
  if (!/^\d{6}$/.test(code)) {
    throw new ValidationError('El código debe tener exactamente 6 dígitos numéricos.', 400, 'code');
  }
  const otpHash = hashVerificationOtp(email, code);

  return runInTransaction(db, async (tx) => {
    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, u.email, u.nombre, u.activo
       FROM email_tokens et
       INNER JOIN usuarios u ON u.id = et.usuario_id
       WHERE et.token_hash = ? AND et.tipo = 'verificacion' AND lower(u.email) = ?`,
      [otpHash, email],
    );

    if (!row) {
      throw new ValidationError('El código ingresado es incorrecto. Revisá tu correo e intentá nuevamente.', 400, 'code');
    }
    if (row.used_at) {
      throw new ValidationError('Este código de verificación ya fue utilizado.', 400, 'code');
    }
    if (!row.activo) {
      throw new ValidationError('La cuenta asociada está inactiva.', 403, 'code');
    }
    if (isTimestampExpired(row.expires_at)) {
      throw new ValidationError('El código de verificación venció. Solicitá uno nuevo.', 400, 'code');
    }

    await tx.run(
      "UPDATE usuarios SET email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [row.usuario_id],
    );
    await tx.run(
      "UPDATE email_tokens SET used_at = datetime('now') WHERE usuario_id = ? AND tipo = 'verificacion' AND used_at IS NULL",
      [row.usuario_id],
    );

    return { email: row.email, nombre: row.nombre, verified: true };
  });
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
  const otpHash = hashVerificationOtp(user.email, otpCode);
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
  const emailDeliveryRaw = await dispatchEmail(db, config, {
    to: user.email,
    subject: `Tu nuevo código de verificación es ${otpCode} — PFstudio`,
    text: `Hola ${user.nombre},\n\nTu nuevo código de verificación de 6 dígitos es: ${otpCode}\n\nTambién podés confirmar tu correo electrónico en PFstudio ingresando a:\n${verifyUrl}`,
    html: `<p>Hola <strong>${escapeHtml(user.nombre)}</strong>,</p><p>Tu nuevo código de verificación de 6 dígitos es: <strong style="font-size:20px;letter-spacing:0.2em;color:#8D004A">${otpCode}</strong></p><p>O hacé clic para confirmar tu cuenta: <a href="${verifyUrl}">Verificar mi correo</a></p>`,
    actionUrl: verifyUrl,
    tipo: 'verificacion',
  });

  const emailDelivery = {
    ...emailDeliveryRaw,
    previewCode: config.smtp.enabled ? null : otpCode,
  };

  return { sent: true, emailDelivery };
}

export async function loginUser(db, config, payload, meta = {}) {
  const email = validateEmailAddress(payload?.email, 'email');
  const password = requireString(payload?.password, 'Contraseña', { min: 1, max: 200, field: 'password' });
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

  if (!verifyPassword(password, userRow.password_hash)) {
    throw new ValidationError(
      'La contraseña ingresada es inválida. Verificá mayúsculas y caracteres especiales.',
      401,
      'password',
    );
  }

  if (!userRow.email_verificado) {
    const err = new ValidationError(
      'Tu email todavía no fue verificado. Revisá tu correo o reenviá el enlace de verificación.',
      403,
      'email',
    );
    err.code = 'EMAIL_NOT_VERIFIED';
    throw err;
  }

  const rawSessionToken = generateSecureToken(32);
  const tokenHash = sha256(rawSessionToken);
  const ttlHours = rememberMe ? config.sessionTtlHours : Math.min(8, config.sessionTtlHours);
  const expiresAt = futureUtcTimestamp(db, ttlHours * 60);

  await db.run(
    `INSERT INTO sesiones (token_hash, usuario_id, ip, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [tokenHash, userRow.id, meta.ip || null, meta.userAgent || null, expiresAt],
  );

  const userDto = await buildUserSessionDTO(db, userRow);
  const signedCookie = signValue(rawSessionToken, config.sessionSecret);

  return {
    user: userDto,
    signedCookie,
    maxAgeSeconds: ttlHours * 3600,
  };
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
  await db.run("UPDATE sesiones SET revoked_at = datetime('now') WHERE token_hash = ?", [tokenHash]);
}

export async function requestPasswordRecovery(db, config, rawEmail) {
  const email = validateEmailAddress(rawEmail, 'email');
  const user = await db.get(
    'SELECT id, nombre, email, activo, deleted_at FROM usuarios WHERE lower(email) = ?',
    [email],
  );

  if (!user || !user.activo || user.deleted_at) {
    return {
      sent: true,
      message: 'Si el correo está registrado y activo, te enviamos un enlace para restablecer tu contraseña.',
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
  const emailDelivery = await dispatchEmail(db, config, {
    to: user.email,
    subject: 'Recuperación de contraseña — PFstudio',
    text: `Hola ${user.nombre},\n\nRecibimos una solicitud para restablecer tu contraseña en PFstudio. Usá este enlace dentro de los próximos ${config.passwordResetTtlMinutes} minutos:\n\n${resetUrl}\n\nSi no solicitaste el cambio, podés ignorar este correo.`,
    html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #d5d9e3;border-radius:16px">
      <h2 style="color:#C4116B;margin:0 0 12px">Recuperar contraseña</h2>
      <p style="color:#14161F;line-height:1.5">Hola ${escapeHtml(user.nombre)}, hacé clic en el botón para elegir una contraseña nueva:</p>
      <p style="margin:24px 0"><a href="${resetUrl}" style="background:#C4116B;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold">Restablecer contraseña</a></p>
      <p style="font-size:12px;color:#4F5567">El enlace vence en ${config.passwordResetTtlMinutes} minutos.</p>
    </div>`,
    actionUrl: resetUrl,
    tipo: 'recuperacion',
  });

  return {
    sent: true,
    message: 'Te enviamos un correo con el enlace para crear una nueva contraseña.',
    emailDelivery,
  };
}

export async function checkResetToken(db, rawToken) {
  const token = requireString(rawToken, 'Token', { min: 16, max: 200, field: 'token' });
  const tokenHash = sha256(token);
  const row = await db.get(
    `SELECT et.id, et.expires_at, et.used_at, u.email, u.nombre, u.activo
     FROM email_tokens et
     INNER JOIN usuarios u ON u.id = et.usuario_id
     WHERE et.token_hash = ? AND et.tipo = 'recuperacion'`,
    [tokenHash],
  );

  if (!row || row.used_at || !row.activo) {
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

  return runInTransaction(db, async (tx) => {
    const row = await tx.get(
      `SELECT et.id, et.usuario_id, et.expires_at, et.used_at, u.email, u.activo
       FROM email_tokens et
       INNER JOIN usuarios u ON u.id = et.usuario_id
       WHERE et.token_hash = ? AND et.tipo = 'recuperacion'`,
      [tokenHash],
    );

    if (!row || row.used_at || !row.activo) {
      throw new ValidationError('El enlace de recuperación es inválido o ya fue utilizado.', 400, 'token');
    }
    if (isTimestampExpired(row.expires_at)) {
      throw new ValidationError('El enlace de recuperación venció. Solicitá uno nuevo.', 400, 'token');
    }

    const newHash = hashPassword(password);
    await tx.run(
      "UPDATE usuarios SET password_hash = ?, email_verificado = TRUE, updated_at = datetime('now') WHERE id = ?",
      [newHash, row.usuario_id],
    );
    await tx.run("UPDATE email_tokens SET used_at = datetime('now') WHERE id = ?", [row.id]);
    await tx.run(
      "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
      [row.usuario_id],
    );

    return { reset: true, email: row.email };
  });
}
