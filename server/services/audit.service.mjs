export async function recordUserAuditEvent(
  db,
  {
    usuarioId = null,
    usuarioNombre = null,
    usuarioEmail = null,
    evento,
    detalle,
    ip = null,
  },
) {
  if (!db || !evento || !detalle) return;
  try {
    await db.run(
      `INSERT INTO auditoria_usuarios (usuario_id, usuario_nombre, usuario_email, evento, detalle, ip)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        usuarioId ? Number(usuarioId) : null,
        usuarioNombre ? String(usuarioNombre).slice(0, 120) : null,
        usuarioEmail ? String(usuarioEmail).trim().toLowerCase().slice(0, 160) : null,
        String(evento).slice(0, 40),
        String(detalle).slice(0, 400),
        ip ? String(ip).slice(0, 64) : null,
      ],
    );
    // Opportunistic retention cap to prevent unbounded table growth under failed-login floods
    await db.run(
      `DELETE FROM auditoria_usuarios
       WHERE id NOT IN (SELECT id FROM auditoria_usuarios ORDER BY id DESC LIMIT 5000)`,
    );
  } catch {
    // Audit logging must never interrupt primary auth flows
  }
}

function normalizeIsoTimestamp(raw) {
  if (!raw) return new Date(0).toISOString();
  if (raw instanceof Date) return raw.toISOString();
  const str = String(raw);
  return str.includes('T') ? str : `${str.replace(' ', 'T')}Z`;
}

function formatReadableTimestamp(raw) {
  if (!raw) return '';
  if (raw instanceof Date) return raw.toISOString();
  return String(raw);
}

export async function listUserAuditLogs(db, { search = '', evento = 'all', limit = 150 } = {}) {
  const safeLimit = Math.max(1, Math.min(300, Number(limit) || 150));

  const [directRows, groupedCounts, existingUsers] = await Promise.all([
    db.all(
      `SELECT a.id, a.usuario_id,
              COALESCE(a.usuario_nombre, u.nombre) AS usuario_nombre,
              COALESCE(a.usuario_email, u.email) AS usuario_email,
              a.evento, a.detalle, a.ip, a.created_at
       FROM auditoria_usuarios a
       LEFT JOIN usuarios u ON u.id = a.usuario_id
       ORDER BY a.id DESC
       LIMIT ?`,
      [Math.max(safeLimit, 150)],
    ),
    db.all('SELECT evento, COUNT(*) AS c FROM auditoria_usuarios GROUP BY evento'),
    db.all(
      `SELECT u.id, u.nombre, u.email, u.email_verificado, u.created_at, p.nombre AS perfil_nombre
       FROM usuarios u
       INNER JOIN perfiles p ON p.id = u.perfil_id
       WHERE NOT EXISTS (
         SELECT 1 FROM auditoria_usuarios a
         WHERE a.evento = 'REGISTRO' AND lower(a.usuario_email) = lower(u.email)
       )
       ORDER BY u.id DESC
       LIMIT 100`,
    ),
  ]);

  const normalized = directRows.map((r) => ({
    id: `audit-${r.id}`,
    usuarioId: r.usuario_id ?? null,
    usuarioNombre: r.usuario_nombre || 'Usuario',
    usuarioEmail: r.usuario_email || '',
    evento: r.evento,
    detalle: r.detalle,
    ip: r.ip || null,
    createdAt: formatReadableTimestamp(r.created_at),
    sortTs: Date.parse(normalizeIsoTimestamp(r.created_at)) || 0,
  }));

  // Backfill historical user registrations for seeded/legacy accounts lacking an explicit REGISTRO audit row
  for (const u of existingUsers) {
    normalized.push({
      id: `hist-reg-${u.id}`,
      usuarioId: u.id,
      usuarioNombre: u.nombre,
      usuarioEmail: u.email,
      evento: 'REGISTRO',
      detalle: `Cuenta registrada con perfil ${u.perfil_nombre}${u.email_verificado ? ' (correo verificado)' : ' (pendiente de verificación)'}.`,
      ip: null,
      createdAt: formatReadableTimestamp(u.created_at),
      sortTs: Date.parse(normalizeIsoTimestamp(u.created_at)) || 0,
    });
  }

  let backfilledLogins = 0;
  let backfilledLogouts = 0;
  if (directRows.length === 0) {
    const recentSessions = await db.all(
      `SELECT s.id, s.usuario_id, s.ip, s.created_at, s.revoked_at, u.nombre, u.email
       FROM sesiones s
       INNER JOIN usuarios u ON u.id = s.usuario_id
       ORDER BY s.id DESC
       LIMIT 40`,
    );
    for (const s of recentSessions) {
      if (s.revoked_at) backfilledLogouts += 1;
      else backfilledLogins += 1;
      normalized.push({
        id: `hist-sess-${s.id}`,
        usuarioId: s.usuario_id,
        usuarioNombre: s.nombre,
        usuarioEmail: s.email,
        evento: s.revoked_at ? 'LOGOUT' : 'LOGIN_EXITOSO',
        detalle: s.revoked_at
          ? 'Sesión cerrada o revocada por el usuario.'
          : 'Inicio de sesión activo registrado en el sistema.',
        ip: s.ip || null,
        createdAt: formatReadableTimestamp(s.revoked_at || s.created_at),
        sortTs: Date.parse(normalizeIsoTimestamp(s.revoked_at || s.created_at)) || 0,
      });
    }
  }

  normalized.sort((a, b) => b.sortTs - a.sortTs);

  // Exact SQL-backed summary across ALL audit rows (never truncated by `limit`)
  const countByEvent = new Map(groupedCounts.map((row) => [row.evento, Number(row.c || 0)]));
  const directTotal = groupedCounts.reduce((acc, row) => acc + Number(row.c || 0), 0);
  const summary = {
    total: directTotal + existingUsers.length + backfilledLogins + backfilledLogouts,
    registros: (countByEvent.get('REGISTRO') || 0) + existingUsers.length,
    logins: (countByEvent.get('LOGIN_EXITOSO') || 0) + backfilledLogins,
    verificaciones: countByEvent.get('VERIFICACION_EMAIL') || 0,
    recuperacion:
      (countByEvent.get('SOLICITUD_RECUPERACION') || 0) + (countByEvent.get('CAMBIO_CLAVE') || 0),
    logouts: (countByEvent.get('LOGOUT') || 0) + backfilledLogouts,
    alertas:
      (countByEvent.get('LOGIN_FALLIDO') || 0) + (countByEvent.get('ALERTA_VERIFICACION') || 0),
  };

  let filtered = normalized;
  const cleanEvent = String(evento || 'all').trim().toUpperCase();
  if (cleanEvent && cleanEvent !== 'ALL') {
    if (cleanEvent === 'RECUPERACION') {
      filtered = filtered.filter(
        (l) => l.evento === 'SOLICITUD_RECUPERACION' || l.evento === 'CAMBIO_CLAVE',
      );
    } else if (cleanEvent === 'ALERTAS') {
      filtered = filtered.filter(
        (l) => l.evento === 'LOGIN_FALLIDO' || l.evento === 'ALERTA_VERIFICACION',
      );
    } else {
      filtered = filtered.filter((l) => l.evento === cleanEvent);
    }
  }

  const trimmedSearch = String(search || '').trim().toLowerCase().slice(0, 120);
  if (trimmedSearch) {
    filtered = filtered.filter(
      (l) =>
        l.usuarioNombre.toLowerCase().includes(trimmedSearch) ||
        l.usuarioEmail.toLowerCase().includes(trimmedSearch) ||
        l.detalle.toLowerCase().includes(trimmedSearch) ||
        (l.ip && l.ip.toLowerCase().includes(trimmedSearch)),
    );
  }

  return {
    logs: filtered.slice(0, safeLimit).map(({ sortTs: _unused, ...rest }) => rest),
    summary,
  };
}
