import { hashPassword } from '../crypto.mjs';
import { runInTransaction } from '../db.mjs';
import { SOLE_ADMIN_EMAIL } from '../env.mjs';
import {
  optionalString,
  requireString,
  validateEmailAddress,
  validateNumberRange,
  validateOptionalPhone,
  validatePasswordConfirmation,
  validatePasswordPolicy,
  ValidationError,
} from '../validation.mjs';

const REQUIRED_ADMIN_MODULES = [
  'dashboard',
  'usuarios',
  'perfiles',
  'tablas_maestras',
  'transacciones',
  'mis_pedidos',
];
const MAX_MODULO_IDS = 50;

export function isSoleAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === SOLE_ADMIN_EMAIL;
}

function assertSoleAdminActor(actorUser) {
  if (
    !actorUser ||
    actorUser.perfil?.codigo !== 'admin' ||
    !isSoleAdminEmail(actorUser.email)
  ) {
    throw new ValidationError(
      'Solo el administrador único autorizado puede realizar esta operación.',
      403,
    );
  }
}

function escapeSqlLike(value) {
  return String(value).replace(/[\\%_]/g, '\\$&');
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

function isProtectedSoleAdminRow(userRow) {
  return Boolean(
    userRow && (userRow.perfil_codigo === 'admin' || isSoleAdminEmail(userRow.email)),
  );
}

function assertNotSoleAdmin(userRow, verb = 'modificar') {
  if (isProtectedSoleAdminRow(userRow)) {
    throw new ValidationError(
      `No se puede ${verb} la cuenta del administrador único (${SOLE_ADMIN_EMAIL}).`,
      409,
    );
  }
}

export async function listUsers(db, { search = '', status = 'all' } = {}) {
  const where = [];
  const params = [];

  if (status === 'active') {
    where.push('u.activo = TRUE AND u.deleted_at IS NULL');
  } else if (status === 'inactive') {
    where.push('(u.activo = FALSE OR u.deleted_at IS NOT NULL)');
  }

  const trimmed = String(search || '').trim().toLowerCase().slice(0, 120);
  if (trimmed) {
    const escaped = escapeSqlLike(trimmed);
    where.push(
      "(lower(u.nombre) LIKE ? ESCAPE '\\' OR lower(u.email) LIKE ? ESCAPE '\\' OR lower(p.nombre) LIKE ? ESCAPE '\\')",
    );
    const like = `%${escaped}%`;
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
     ORDER BY u.activo DESC, u.id ASC
     LIMIT 500`,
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
    esUnicoAdmin: isProtectedSoleAdminRow(r),
  }));
}

export async function createUser(db, payload, actorUser) {
  assertSoleAdminActor(actorUser);
  const nombre = requireString(payload?.nombre, 'Nombre', { min: 2, max: 120, field: 'nombre' });
  const email = validateEmailAddress(payload?.email, 'email');
  const whatsapp = validateOptionalPhone(payload?.whatsapp, 'whatsapp');
  const password = validatePasswordPolicy(payload?.password, 'password');
  if (payload?.confirmPassword !== undefined) {
    validatePasswordConfirmation(password, payload.confirmPassword);
  }
  const perfilId = validateNumberRange(payload?.perfilId, 'Perfil', {
    min: 1,
    integer: true,
    field: 'perfilId',
  });
  const emailVerificado = payload?.emailVerificado !== false;

  if (isSoleAdminEmail(email)) {
    throw new ValidationError(
      `El correo ${SOLE_ADMIN_EMAIL} está reservado exclusivamente para el administrador único.`,
      409,
      'email',
    );
  }

  const passwordHash = await hashPassword(password);

  const newUserId = await runInTransaction(db, async (tx) => {
    const dup = await tx.get('SELECT id FROM usuarios WHERE lower(email) = ?', [email]);
    if (dup) {
      throw new ValidationError('Ya existe un usuario registrado con ese email.', 409, 'email');
    }

    const profile = await tx.get(
      'SELECT id, codigo, activo, deleted_at FROM perfiles WHERE id = ?',
      [perfilId],
    );
    if (!profile || !profile.activo || profile.deleted_at) {
      throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
    }
    if (profile.codigo !== 'cliente') {
      throw new ValidationError(
        `Solo existe un administrador único (${SOLE_ADMIN_EMAIL}). Los demás usuarios únicamente pueden crearse con el perfil Cliente.`,
        403,
        'perfilId',
      );
    }

    const info = await tx.run(
      `INSERT INTO usuarios (nombre, email, whatsapp, password_hash, perfil_id, email_verificado, activo)
       VALUES (?, ?, ?, ?, ?, ?, TRUE)`,
      [nombre, email, whatsapp, passwordHash, perfilId, emailVerificado],
    );
    return Number(info.lastInsertRowid);
  });

  return getUserWithProfile(db, newUserId);
}

export async function updateUser(db, userId, payload, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const nombre = requireString(payload?.nombre, 'Nombre', { min: 2, max: 120, field: 'nombre' });
  const email = validateEmailAddress(payload?.email, 'email');
  const whatsapp = validateOptionalPhone(payload?.whatsapp, 'whatsapp');
  const perfilId = validateNumberRange(payload?.perfilId, 'Perfil', {
    min: 1,
    integer: true,
    field: 'perfilId',
  });

  let newPasswordHash = null;
  if (payload?.password && String(payload.password).length > 0) {
    const pwd = validatePasswordPolicy(payload.password, 'password');
    if (payload?.confirmPassword !== undefined) {
      validatePasswordConfirmation(pwd, payload.confirmPassword);
    }
    newPasswordHash = await hashPassword(pwd);
  }

  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF u' : '';

  await runInTransaction(db, async (tx) => {
    const existing = await tx.get(
      `SELECT u.id, u.nombre, u.email, u.whatsapp, u.perfil_id, u.email_verificado,
              u.activo, u.deleted_at, p.codigo AS perfil_codigo, p.nombre AS perfil_nombre
       FROM usuarios u
       INNER JOIN perfiles p ON p.id = u.perfil_id
       WHERE u.id = ?${lockClause}`,
      [id],
    );
    if (!existing) {
      throw new ValidationError('Usuario no encontrado.', 404);
    }

    assertNotSoleAdmin(existing, 'modificar');

    if (isSoleAdminEmail(email)) {
      throw new ValidationError(
        `El correo ${SOLE_ADMIN_EMAIL} está reservado exclusivamente para el administrador único.`,
        409,
        'email',
      );
    }

    const emailVerificado =
      payload?.emailVerificado === undefined
        ? Boolean(existing.email_verificado)
        : Boolean(payload.emailVerificado);

    const dup = await tx.get('SELECT id FROM usuarios WHERE lower(email) = ? AND id != ?', [
      email,
      id,
    ]);
    if (dup) {
      throw new ValidationError('Ya existe otro usuario con ese email.', 409, 'email');
    }

    const profile = await tx.get(
      'SELECT id, codigo, activo, deleted_at FROM perfiles WHERE id = ?',
      [perfilId],
    );
    if (!profile || !profile.activo || profile.deleted_at) {
      throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
    }
    if (profile.codigo !== 'cliente') {
      throw new ValidationError(
        `No se permite asignar el perfil Administrador. Solo existe un administrador único (${SOLE_ADMIN_EMAIL}).`,
        403,
        'perfilId',
      );
    }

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

    const emailChanged = email !== String(existing.email || '').toLowerCase();
    const profileChanged = perfilId !== Number(existing.perfil_id);
    if (newPasswordHash || !emailVerificado || emailChanged || profileChanged) {
      await tx.run(
        "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
        [id],
      );
    }
  });

  return getUserWithProfile(db, id);
}

export async function assignProfileToUser(db, userId, perfilIdRaw, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const perfilId = validateNumberRange(perfilIdRaw, 'Perfil', {
    min: 1,
    integer: true,
    field: 'perfilId',
  });
  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF u' : '';

  await runInTransaction(db, async (tx) => {
    const existing = await tx.get(
      `SELECT u.id, u.email, u.perfil_id, u.email_verificado, u.activo, u.deleted_at,
              p.codigo AS perfil_codigo
       FROM usuarios u
       INNER JOIN perfiles p ON p.id = u.perfil_id
       WHERE u.id = ?${lockClause}`,
      [id],
    );
    if (!existing) {
      throw new ValidationError('Usuario no encontrado.', 404);
    }

    assertNotSoleAdmin(existing, 'modificar el perfil de');

    const profile = await tx.get(
      'SELECT id, codigo, activo, deleted_at FROM perfiles WHERE id = ?',
      [perfilId],
    );
    if (!profile || !profile.activo || profile.deleted_at) {
      throw new ValidationError('El perfil seleccionado no existe o está inactivo.', 400, 'perfilId');
    }
    if (profile.codigo !== 'cliente') {
      throw new ValidationError(
        `No se permite asignar el perfil Administrador. Solo existe un administrador único (${SOLE_ADMIN_EMAIL}).`,
        403,
        'perfilId',
      );
    }

    await tx.run("UPDATE usuarios SET perfil_id = ?, updated_at = datetime('now') WHERE id = ?", [
      perfilId,
      id,
    ]);
    await tx.run(
      "UPDATE sesiones SET revoked_at = datetime('now') WHERE usuario_id = ? AND revoked_at IS NULL",
      [id],
    );
  });

  return getUserWithProfile(db, id);
}

export async function softDeleteUser(db, userId, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF u' : '';

  await runInTransaction(db, async (tx) => {
    const existing = await tx.get(
      `SELECT u.id, u.email, u.perfil_id, u.email_verificado, u.activo, u.deleted_at,
              p.codigo AS perfil_codigo
       FROM usuarios u
       INNER JOIN perfiles p ON p.id = u.perfil_id
       WHERE u.id = ?${lockClause}`,
      [id],
    );
    if (!existing) {
      throw new ValidationError('Usuario no encontrado.', 404);
    }

    assertNotSoleAdmin(existing, 'dar de baja');

    if (!existing.activo || existing.deleted_at) {
      throw new ValidationError('El usuario ya se encuentra dado de baja.', 400);
    }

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

export async function restoreUser(db, userId, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(userId, 'ID de usuario', { min: 1, integer: true });
  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE OF u' : '';

  await runInTransaction(db, async (tx) => {
    const existing = await tx.get(
      `SELECT u.id, u.email, u.perfil_id, u.activo, u.deleted_at,
              p.codigo AS perfil_codigo, p.activo AS perfil_activo, p.deleted_at AS perfil_deleted_at
       FROM usuarios u
       INNER JOIN perfiles p ON p.id = u.perfil_id
       WHERE u.id = ?${lockClause}`,
      [id],
    );
    if (!existing) {
      throw new ValidationError('Usuario no encontrado.', 404);
    }
    if (existing.perfil_codigo === 'admin' && !isSoleAdminEmail(existing.email)) {
      throw new ValidationError(
        `No se puede reactivar una cuenta con perfil Administrador distinta de ${SOLE_ADMIN_EMAIL}.`,
        403,
      );
    }
    if (!existing.perfil_activo || existing.perfil_deleted_at) {
      throw new ValidationError(
        'No se puede reactivar este usuario porque su perfil asignado está dado de baja. Reactivá el perfil primero.',
        409,
      );
    }

    await tx.run(
      "UPDATE usuarios SET activo = TRUE, deleted_at = NULL, updated_at = datetime('now') WHERE id = ?",
      [id],
    );
  });

  return getUserWithProfile(db, id);
}

// ============================================================================
// Módulos y Perfiles (modelo estricto de 2 roles: admin y cliente)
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
     WHERE p.codigo IN ('admin', 'cliente')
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

export async function createProfile(_db, _payload, actorUser) {
  assertSoleAdminActor(actorUser);
  throw new ValidationError(
    `El sistema admite únicamente dos perfiles: Administrador único (${SOLE_ADMIN_EMAIL}) y Cliente.`,
    403,
  );
}

export async function updateProfile(db, profileId, payload, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const existing = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!existing || !existing.activo || existing.deleted_at) {
    throw new ValidationError('Perfil no encontrado o inactivo.', 404);
  }
  if (existing.codigo !== 'admin' && existing.codigo !== 'cliente') {
    throw new ValidationError('Solo se permiten los perfiles del sistema Administrador y Cliente.', 403);
  }

  const nombre = requireString(payload?.nombre, 'Nombre del perfil', {
    min: 2,
    max: 120,
    field: 'nombre',
  });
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
    await setProfileModules(db, id, payload.moduloIds, actorUser);
  }

  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function setProfileModules(db, profileId, moduloIdsRaw, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const profile = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!profile || !profile.activo || profile.deleted_at) {
    throw new ValidationError('Perfil no encontrado o inactivo.', 404);
  }
  if (profile.codigo !== 'admin' && profile.codigo !== 'cliente') {
    throw new ValidationError('Solo se permiten los perfiles del sistema Administrador y Cliente.', 403);
  }

  if (!Array.isArray(moduloIdsRaw)) {
    throw new ValidationError('Debés enviar una lista válida de módulos.', 400, 'moduloIds');
  }
  if (moduloIdsRaw.length > MAX_MODULO_IDS) {
    throw new ValidationError(`La lista de módulos no puede superar los ${MAX_MODULO_IDS} elementos.`, 400, 'moduloIds');
  }

  const uniqueIds = [...new Set(moduloIdsRaw.map(Number).filter((n) => Number.isInteger(n) && n > 0))];

  const allMods = await db.all('SELECT id, codigo FROM modulos WHERE activo = TRUE');
  const modById = new Map(allMods.map((m) => [Number(m.id), m]));

  for (const modId of uniqueIds) {
    if (!modById.has(modId)) {
      throw new ValidationError(`El módulo #${modId} no existe.`, 400, 'moduloIds');
    }
  }

  if (profile.codigo === 'admin') {
    for (const reqCode of REQUIRED_ADMIN_MODULES) {
      const mod = allMods.find((m) => m.codigo === reqCode);
      if (mod && !uniqueIds.includes(Number(mod.id))) {
        throw new ValidationError(
          'El perfil Administrador único debe conservar todos los módulos del sistema.',
          409,
          'moduloIds',
        );
      }
    }
  }

  if (profile.codigo === 'cliente') {
    if (uniqueIds.length > 0) {
      throw new ValidationError(
        'Los clientes no tienen acceso al panel administrativo y no pueden recibir módulos.',
        403,
        'moduloIds',
      );
    }
  }

  await runInTransaction(db, async (tx) => {
    await tx.run('DELETE FROM perfil_modulos WHERE perfil_id = ?', [id]);
    for (const modId of uniqueIds) {
      await tx.run(
        'INSERT OR IGNORE INTO perfil_modulos (perfil_id, modulo_id) VALUES (?, ?)',
        [id, modId],
      );
    }
    await tx.run("UPDATE perfiles SET updated_at = datetime('now') WHERE id = ?", [id]);
    if (profile.codigo !== 'admin') {
      await tx.run(
        `UPDATE sesiones
         SET revoked_at = datetime('now')
         WHERE revoked_at IS NULL
           AND usuario_id IN (SELECT id FROM usuarios WHERE perfil_id = ?)`,
        [id],
      );
    }
  });

  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function softDeleteProfile(db, profileId, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const lockClause = db.engine === 'postgresql' ? ' FOR UPDATE' : '';

  await runInTransaction(db, async (tx) => {
    const profile = await tx.get(`SELECT * FROM perfiles WHERE id = ?${lockClause}`, [id]);
    if (!profile) {
      throw new ValidationError('Perfil no encontrado.', 404);
    }
    if (profile.es_sistema || profile.codigo === 'admin' || profile.codigo === 'cliente') {
      throw new ValidationError('No se puede dar de baja un perfil del sistema.', 409);
    }

    const assignedActiveRow = await tx.get(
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

    await tx.run(
      "UPDATE perfiles SET activo = FALSE, deleted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
      [id],
    );
  });

  return (await listProfiles(db)).find((p) => p.id === id);
}

export async function restoreProfile(db, profileId, actorUser) {
  assertSoleAdminActor(actorUser);
  const id = validateNumberRange(profileId, 'ID de perfil', { min: 1, integer: true });
  const profile = await db.get('SELECT * FROM perfiles WHERE id = ?', [id]);
  if (!profile) {
    throw new ValidationError('Perfil no encontrado.', 404);
  }
  if (profile.codigo !== 'admin' && profile.codigo !== 'cliente') {
    throw new ValidationError(
      'No se pueden reactivar perfiles personalizados fuera del modelo Administrador y Cliente.',
      403,
    );
  }

  await db.run(
    "UPDATE perfiles SET activo = TRUE, deleted_at = NULL, updated_at = datetime('now') WHERE id = ?",
    [id],
  );
  return (await listProfiles(db)).find((p) => p.id === id);
}
