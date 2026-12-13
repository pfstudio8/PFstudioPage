import { hashPassword } from '../crypto.mjs';
import { runInTransaction } from '../db.mjs';
import {
  optionalString,
  requireString,
  validateCodeFormat,
  validateEmailAddress,
  validateNumberRange,
  validateOptionalPhone,
  validatePasswordConfirmation,
  validatePasswordPolicy,
  ValidationError,
} from '../validation.mjs';

export async function countActiveAdmins(db) {
  const row = await db.get(
    `SELECT COUNT(*) AS c
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE p.codigo = 'admin'
       AND p.activo = TRUE
       AND u.activo = TRUE
       AND u.email_verificado = TRUE
       AND u.deleted_at IS NULL`,
  );
  return Number(row?.c || 0);
}

async function getUserWithProfile(db, userId) {
  return db.get(
    `SELECT u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
            u.activo, u.deleted_at, u.created_at, u.updated_at,
            p.codigo AS perfil_codigo, p.nombre AS perfil_nombre
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     WHERE u.id = ?`,
    [userId],
  );
}

async function assertNotSoleAdmin(db, userRow, verb = 'modificar') {
  const isVerifiedActiveAdmin =
    userRow.perfil_codigo === 'admin' &&
    Boolean(userRow.activo) &&
    Boolean(userRow.email_verificado) &&
    !userRow.deleted_at;
  if (isVerifiedActiveAdmin && (await countActiveAdmins(db)) <= 1) {
    throw new ValidationError(
      `No se puede ${verb} el único administrador activo existente. Creá o asigná otro administrador primero.`,
      409,
    );
  }
}

export async function listUsers(db, { search = '', status = 'all' } = {}) {
  const activeAdmins = await countActiveAdmins(db);
  const where = [];
  const params = [];

  if (status === 'active') {
    where.push('u.activo = TRUE AND u.deleted_at IS NULL');
  } else if (status === 'inactive') {
    where.push('(u.activo = FALSE OR u.deleted_at IS NOT NULL)');
  }

  const trimmed = String(search || '').trim().toLowerCase();
  if (trimmed) {
    where.push('(lower(u.nombre) LIKE ? OR lower(u.email) LIKE ? OR lower(p.nombre) LIKE ?)');
    const like = `%${trimmed}%`;
    params.push(like, like, like);
  }

  const clause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.all(
    `SELECT u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
            u.activo, u.deleted_at, u.created_at, u.updated_at,
            p.codigo AS perfil_codigo, p.nombre AS perfil_nombre
     FROM usuarios u
     INNER JOIN perfiles p ON p.id = u.perfil_id
     ${clause}
     ORDER BY u.activo DESC, u.id ASC`,
    params,
  );

  return rows.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    email: r.email,
    whatsapp: r.whatsapp || '',
    perfilId: r.perfil_id,
    perfilCodigo: r.perfil_codigo,
    perfilNombre: r.perfil_nombre,
    emailVerificado: Boolean(r.email_verificado),
    activo: Boolean(r.activo) && !r.deleted_at,
    deletedAt: r.deleted_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    esUnicoAdmin:
      r.perfil_codigo === 'admin' &&
      Boolean(r.activo) &&
      Boolean(r.email_verificado) &&
      !r.deleted_at &&
      activeAdmins <= 1,
  }));
}

export async function createUser(db, payload) {
  const nombre = requireString(payload?.nombre, 'Nombre', { min: 2, max: 120, field: 'nombre' });
  const email = validateEmailAddress(payload?.email, 'email');
  const whatsapp = validateOptionalPhone(payload?.whatsapp, 'whatsapp');
  const password = validatePasswordPolicy(payload?.password, 'password');
  if (payload?.confirmPassword !== undefined) {
    validatePasswordConfirmation(password, payload.confirmPassword);
  }
  const perfilId = validateNumberRange(payload?.perfilId, 'Perfil', { min: 1, integer: true, field: 'perfilId' });
  const emailVerificado = payload?.emailVerificado !== false;

  const dup = await db.get('SELECT id FROM usuarios WHERE lower(email) = ?', [email]);
  if (dup) {
    throw new ValidationError('Ya existe un usuario registrado con ese email.', 409, 'email');
  }

  const profile = await db.get('SELECT id, activo FROM perfiles WHERE id = ?', [perfilId]);
  if (!profile || !profile.activo) {
    throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
  }

  const info = await db.run(
    `INSERT INTO usuarios (nombre, email, whatsapp, password_hash, perfil_id, email_verificado, activo)
     VALUES (?, ?, ?, ?, ?, ?, TRUE)`,
    [nombre, email, whatsapp, hashPassword(password), perfilId, emailVerificado],
  );

  return getUserWithProfile(db, Number(info.lastInsertRowid));
}

export async function updateUser(db, userId, payload) {
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const existing = await getUserWithProfile(db, id);
  if (!existing) {
    throw new ValidationError('Usuario no encontrado.', 404);
  }

  // Regla de negocio: No permitir modificar el único administrador existente
  await assertNotSoleAdmin(db, existing, 'modificar');

  const nombre = requireString(payload?.nombre, 'Nombre', { min: 2, max: 120, field: 'nombre' });
  const email = validateEmailAddress(payload?.email, 'email');
  const whatsapp = validateOptionalPhone(payload?.whatsapp, 'whatsapp');
  const perfilId = validateNumberRange(payload?.perfilId, 'Perfil', { min: 1, integer: true, field: 'perfilId' });
  const emailVerificado =
    payload?.emailVerificado === undefined
      ? Boolean(existing.email_verificado)
      : Boolean(payload.emailVerificado);

  const dup = await db.get('SELECT id FROM usuarios WHERE lower(email) = ? AND id != ?', [email, id]);
  if (dup) {
    throw new ValidationError('Ya existe otro usuario con ese email.', 409, 'email');
  }

  const profile = await db.get('SELECT id, activo FROM perfiles WHERE id = ?', [perfilId]);
  if (!profile || !profile.activo) {
    throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
  }

  let newPasswordHash = null;
  if (payload?.password && String(payload.password).length > 0) {
    const pwd = validatePasswordPolicy(payload.password, 'password');
    if (payload?.confirmPassword !== undefined) {
      validatePasswordConfirmation(pwd, payload.confirmPassword);
    }
    newPasswordHash = hashPassword(pwd);
  }

  await runInTransaction(db, async (tx) => {
    if (newPasswordHash) {
      await tx.run(
        `UPDATE usuarios
         SET nombre = ?, email = ?, whatsapp = ?, perfil_id = ?, email_verificado = ?,
             password_hash = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [nombre, email, whatsapp, perfilId, emailVerificado, newPasswordHash, id],
      );
    } else {
      await tx.run(
        `UPDATE usuarios
         SET nombre = ?, email = ?, whatsapp = ?, perfil_id = ?, email_verificado = ?,
             updated_at = datetime('now')
         WHERE id = ?`,
        [nombre, email, whatsapp, perfilId, emailVerificado, id],
      );
    }
    if (newPasswordHash || !emailVerificado) {
      await tx.run(
        "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
        [id],
      );
    }
  });

  return getUserWithProfile(db, id);
}

export async function assignProfileToUser(db, userId, perfilIdRaw) {
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const perfilId = validateNumberRange(perfilIdRaw, 'Perfil', { min: 1, integer: true, field: 'perfilId' });

  const existing = await getUserWithProfile(db, id);
  if (!existing) {
    throw new ValidationError('Usuario no encontrado.', 404);
  }

  await assertNotSoleAdmin(db, existing, 'modificar el perfil de');

  const profile = await db.get('SELECT id, activo FROM perfiles WHERE id = ?', [perfilId]);
  if (!profile || !profile.activo) {
    throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
  }

  await db.run("UPDATE usuarios SET perfil_id = ?, updated_at = datetime('now') WHERE id = ?", [
    perfilId,
    id,
  ]);
  return getUserWithProfile(db, id);
}

export async function softDeleteUser(db, userId) {
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const existing = await getUserWithProfile(db, id);
  if (!existing) {
    throw new ValidationError('Usuario no encontrado.', 404);
  }

  await assertNotSoleAdmin(db, existing, 'dar de baja');

  if (!existing.activo || existing.deleted_at) {
    throw new ValidationError('El usuario ya se encuentra dado de baja.', 400);
  }

  await runInTransaction(db, async (tx) => {
    await tx.run(
      "UPDATE usuarios SET activo = FALSE, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
      [id],
    );
    await tx.run(
      "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
      [id],
    );
  });

  return getUserWithProfile(db, id);
}

export async function restoreUser(db, userId) {
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const existing = await getUserWithProfile(db, id);
  if (!existing) {
    throw new ValidationError('Usuario no encontrado.', 404);
  }

  const profile = await db.get('SELECT id, activo, deleted_at FROM perfiles WHERE id = ?', [
    existing.perfil_id,
  ]);
  if (!profile || !profile.activo || profile.deleted_at) {
    throw new ValidationError(
      'No se puede reactivar este usuario porque su perfil asignado está dado de baja. Reactivá el perfil primero.',
      409,
    );
  }

  await db.run(
    "UPDATE usuarios SET activo = TRUE, deleted_at = NULL, updated_at = datetime('now') WHERE id = ?",
    [id],
  );
  return getUserWithProfile(db, id);
}

// ============================================================================
// Módulos y Perfiles
// ============================================================================

export async function listModules(db) {
  const rows = await db.all(
    `SELECT id, codigo, nombre, descripcion, ruta, icono, orden, activo
     FROM modulos
     WHERE activo = TRUE
     ORDER BY orden ASC, id ASC`,
  );
  return rows.map((m) => ({
    id: m.id,
    codigo: m.codigo,
    nombre: m.nombre,
    descripcion: m.descripcion,
    ruta: m.ruta,
    icono: m.icono,
    orden: m.orden,
    activo: Boolean(m.activo),
  }));
}

export async function listProfiles(db) {
  const profiles = await db.all(
    `SELECT p.id, p.codigo, p.nombre, p.descripcion, p.es_sistema, p.activo, p.deleted_at,
            p.created_at, p.updated_at,
            (SELECT COUNT(*) FROM usuarios u WHERE u.perfil_id = p.id AND u.activo = TRUE AND u.deleted_at IS NULL) AS usuarios_activos
     FROM perfiles p
     ORDER BY p.es_sistema DESC, p.activo DESC, p.id ASC`,
  );

  const modRows = await db.all(
    `SELECT pm.perfil_id, m.id, m.codigo, m.nombre, m.ruta
     FROM perfil_modulos pm
     INNER JOIN modulos m ON m.id = pm.modulo_id
     WHERE m.activo = TRUE
     ORDER BY m.orden ASC`,
  );

  const byProfile = new Map();
  for (const r of modRows) {
    if (!byProfile.has(r.perfil_id)) byProfile.set(r.perfil_id, []);
    byProfile.get(r.perfil_id).push({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      ruta: r.ruta,
    });
  }

  return profiles.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nombre: p.nombre,
    descripcion: p.descripcion,
    esSistema: Boolean(p.es_sistema),
    activo: Boolean(p.activo) && !p.deleted_at,
    deletedAt: p.deleted_at,
    usuariosActivos: Number(p.usuarios_activos || 0),
    modulos: byProfile.get(p.id) || [],
    moduloIds: (byProfile.get(p.id) || []).map((m) => m.id),
  }));
}

export async function createProfile(db, payload) {
  const codigo = validateCodeFormat(payload?.codigo, 'Código del perfil', 'codigo');
  const nombre = requireString(payload?.nombre, 'Nombre del perfil', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';
  const moduloIds = Array.isArray(payload?.moduloIds) ? payload.moduloIds.map(Number).filter(Number.isInteger) : [];

  const dupCode = await db.get('SELECT id FROM perfiles WHERE lower(codigo) = ?', [codigo]);
  if (dupCode) {
    throw new ValidationError('Ya existe un perfil con ese código.', 409, 'codigo');
  }
  const dupName = await db.get('SELECT id FROM perfiles WHERE lower(nombre) = ?', [nombre.toLowerCase()]);
  if (dupName) {
    throw new ValidationError('Ya existe un perfil con ese nombre.', 409, 'nombre');
  }

  const profileId = await runInTransaction(db, async (tx) => {
    const info = await tx.run(
      'INSERT INTO perfiles (codigo, nombre, descripcion, es_sistema, activo) VALUES (?, ?, ?, FALSE, TRUE)',
      [codigo, nombre, descripcion],
    );
    const id = Number(info.lastInsertRowid);

    for (const modId of moduloIds) {
      const exists = await tx.get('SELECT id FROM modulos WHERE id = ? AND activo = TRUE', [modId]);
      if (exists) {
        await tx.run(
          'INSERT OR IGNORE INTO perfil_modulos (perfil_id, modulo_id) VALUES (?, ?)',
          [id, modId],
        );
      }
    }
    return id;
  });

  return (await listProfiles(db)).find((p) => p.id === profileId);
}

export async function updateProfile(db, profileId, payload) {
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!existing) {
    throw new ValidationError('Perfil no encontrado.', 404);
  }

  const nombre = requireString(payload?.nombre, 'Nombre del perfil', { min: 2, max: 120, field: 'nombre' });
  const descripcion = optionalString(payload?.descripcion, 'Descripción', { max: 300 }) || '';

  const dupName = await db.get('SELECT id FROM perfiles WHERE lower(nombre) = ? AND id != ?', [
    nombre.toLowerCase(),
    id,
  ]);
  if (dupName) {
    throw new ValidationError('Ya existe otro perfil con ese nombre.', 409, 'nombre');
  }

  await db.run(
    "UPDATE perfiles SET nombre = ?, descripcion = ?, updated_at = datetime('now') WHERE id = ?",
    [nombre, descripcion, id],
  );

  if (Array.isArray(payload?.moduloIds)) {
    await setProfileModules(db, id, payload.moduloIds);
  }

  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function setProfileModules(db, profileId, moduloIdsRaw) {
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const profile = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!profile) {
    throw new ValidationError('Perfil no encontrado.', 404);
  }

  if (!Array.isArray(moduloIdsRaw)) {
    throw new ValidationError('Debés enviar una lista válida de módulos.', 400, 'moduloIds');
  }

  const uniqueIds = [...new Set(moduloIdsRaw.map(Number).filter((n) => Number.isInteger(n) && n > 0))];

  if (profile.codigo === 'admin') {
    const coreMods = await db.all(
      "SELECT id, codigo FROM modulos WHERE codigo IN ('dashboard', 'usuarios', 'perfiles')",
    );
    for (const cm of coreMods) {
      if (!uniqueIds.includes(cm.id)) {
        throw new ValidationError(
          'El perfil Administrador del sistema debe conservar los módulos Panel General, Usuarios y Perfiles.',
          409,
          'moduloIds',
        );
      }
    }
  }

  await runInTransaction(db, async (tx) => {
    await tx.run('DELETE FROM perfil_modulos WHERE perfil_id = ?', [id]);
    for (const modId of uniqueIds) {
      const mod = await tx.get('SELECT id FROM modulos WHERE id = ? AND activo = TRUE', [modId]);
      if (!mod) {
        throw new ValidationError(`El módulo #${modId} no existe.`, 400, 'moduloIds');
      }
      await tx.run(
        'INSERT OR IGNORE INTO perfil_modulos (perfil_id, modulo_id) VALUES (?, ?)',
        [id, modId],
      );
    }
    await tx.run("UPDATE perfiles SET updated_at = datetime('now') WHERE id = ?", [id]);
  });

  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function softDeleteProfile(db, profileId) {
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const profile = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!profile) {
    throw new ValidationError('Perfil no encontrado.', 404);
  }
  if (profile.es_sistema || profile.codigo === 'admin') {
    throw new ValidationError('No se puede dar de baja un perfil del sistema.', 409);
  }

  const assignedActiveRow = await db.get(
    'SELECT COUNT(*) AS c FROM usuarios WHERE perfil_id = ? AND activo = TRUE AND deleted_at IS NULL',
    [id],
  );
  const assignedActive = Number(assignedActiveRow?.c || 0);
  if (assignedActive > 0) {
    throw new ValidationError(
      `No se puede dar de baja este perfil porque tiene ${assignedActive} usuario(s) activo(s) asignado(s). Reasigná esos usuarios primero.`,
      409,
    );
  }

  await db.run(
    "UPDATE perfiles SET activo = FALSE, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
    [id],
  );
  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function restoreProfile(db, profileId) {
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const profile = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!profile) {
    throw new ValidationError('Perfil no encontrado.', 404);
  }

  await db.run(
    "UPDATE perfiles SET activo = TRUE, deleted_at = NULL, updated_at = datetime('now') WHERE id = ?",
    [id],
  );
  return (await listProfiles(db)).find((p) => p.id === id);
}
