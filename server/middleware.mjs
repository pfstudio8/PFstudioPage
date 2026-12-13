import { getSharedDatabase } from './db.mjs';
import { getEnvConfig } from './env.mjs';
import {
  checkResetToken,
  getSessionByCookie,
  loginUser,
  logoutByCookie,
  registerUser,
  requestPasswordRecovery,
  resendVerificationEmail,
  resetPasswordWithToken,
  SESSION_COOKIE_NAME,
  verifyEmailOtp,
  verifyEmailToken,
} from './services/auth.service.mjs';
import {
  createCategory,
  createOrderStatus,
  createPaymentMethod,
  createProduct,
  listCategories,
  listOrderStatuses,
  listPaymentMethods,
  listProducts,
  toggleCategoryActive,
  toggleOrderStatusActive,
  togglePaymentMethodActive,
  toggleProductActive,
  updateCategory,
  updateOrderStatus,
  updatePaymentMethod,
  updateProduct,
} from './services/masters.service.mjs';
import {
  assignProfileToUser,
  createProfile,
  createUser,
  listModules,
  listProfiles,
  listUsers,
  restoreProfile,
  restoreUser,
  setProfileModules,
  softDeleteProfile,
  softDeleteUser,
  updateProfile,
  updateUser,
} from './services/rbac.service.mjs';
import {
  createOrderTransaction,
  getDashboardStats,
  listTransactionLogs,
  listTransactions,
  rollbackOrderTransaction,
  updateOrderStatusTransaction,
} from './services/transactions.service.mjs';
import { ValidationError } from './validation.mjs';

export const PROTECTED_PAGE_ROUTES = [
  { prefix: '/panel/usuarios', module: 'usuarios' },
  { prefix: '/panel/perfiles', module: 'perfiles' },
  { prefix: '/panel/maestros', module: 'tablas_maestras' },
  { prefix: '/panel/transacciones', module: 'transacciones' },
  { prefix: '/panel/mis-pedidos', module: 'mis_pedidos' },
  { prefix: '/panel', module: 'dashboard' },
];

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function makeCookieHeader(name, value, maxAgeSeconds, secure = false) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location) {
  res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
  });
  res.end();
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 2 * 1024 * 1024) {
      throw new ValidationError('El cuerpo de la solicitud supera el tamaño máximo permitido.', 413);
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('El formato JSON enviado no es válido.', 400);
  }
}

function hasAnyModule(session, allowedModules) {
  if (!session?.user?.modulos) return false;
  const userMods = new Set(session.user.modulos.map((m) => m.codigo));
  return allowedModules.some((code) => userMods.has(code));
}

function requireAuth(session) {
  if (!session) {
    throw new ValidationError('Debés iniciar sesión para acceder a este recurso.', 401);
  }
  return session;
}

function requireModule(session, allowedModules) {
  const auth = requireAuth(session);
  const list = Array.isArray(allowedModules) ? allowedModules : [allowedModules];
  if (!hasAnyModule(auth, list)) {
    throw new ValidationError(
      'Tu perfil no tiene permisos asignados para acceder a este módulo.',
      403,
    );
  }
  return auth;
}

function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function stripHtmlSuffix(pathname) {
  let clean = normalizePath(pathname);
  if (clean.endsWith('/index.html')) {
    clean = clean.slice(0, -'/index.html'.length) || '/';
  } else if (clean.endsWith('.html')) {
    clean = clean.slice(0, -'.html'.length) || '/';
  } else if (clean.endsWith('.htm')) {
    clean = clean.slice(0, -'.htm'.length) || '/';
  }
  return normalizePath(clean);
}

function isHtmlPageRequest(pathname) {
  const lastSegment = pathname.split('/').pop() || '';
  if (!lastSegment.includes('.')) return true;
  const lower = lastSegment.toLowerCase();
  return lower.endsWith('.html') || lower.endsWith('.htm');
}

function matchProtectedPage(pathname) {
  const clean = stripHtmlSuffix(pathname);
  for (const rule of PROTECTED_PAGE_ROUTES) {
    if (clean === rule.prefix || (rule.prefix !== '/panel' && clean.startsWith(`${rule.prefix}/`))) {
      return rule;
    }
  }
  if (clean.startsWith('/panel/')) {
    return { prefix: '/panel', module: 'dashboard' };
  }
  return null;
}

function getFallbackRouteForSession(session, deniedPathname) {
  const mods = session?.user?.modulos || [];
  const dashboardMod = mods.find((m) => m.codigo === 'dashboard');
  if (dashboardMod && normalizePath(dashboardMod.ruta) !== deniedPathname) {
    return dashboardMod.ruta;
  }
  const otherMod = mods.find((m) => normalizePath(m.ruta) !== deniedPathname);
  return otherMod ? otherMod.ruta : '/';
}

export function createAppMiddleware({ db: customDb = null, envOverrides = {} } = {}) {
  const config = getEnvConfig(envOverrides);
  const getDb = async () => (customDb ? customDb : getSharedDatabase(envOverrides));

  return async function appMiddleware(req, res, next) {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = normalizePath(urlObj.pathname);
    const method = (req.method || 'GET').toUpperCase();

    // 1. Server-side route protection for /panel* HTML pages (Items 17 & 18)
    if (!pathname.startsWith('/api/') && isHtmlPageRequest(pathname)) {
      const rule = matchProtectedPage(pathname);
      if (rule && (method === 'GET' || method === 'HEAD')) {
        try {
          const db = await getDb();
          const cookies = parseCookies(req.headers.cookie);
          const session = await getSessionByCookie(db, config, cookies[SESSION_COOKIE_NAME]);

          if (!session) {
            const nextParam = encodeURIComponent(stripHtmlSuffix(urlObj.pathname) + urlObj.search);
            return sendRedirect(res, `/acceso?next=${nextParam}&motivo=sesion_requerida`);
          }

          if (!hasAnyModule(session, [rule.module])) {
            const fallback = getFallbackRouteForSession(session, stripHtmlSuffix(pathname));
            return sendRedirect(res, `${fallback}?acceso_denegado=${encodeURIComponent(rule.module)}`);
          }
        } catch (err) {
          console.error('[Page Guard Error]', err);
          return sendRedirect(res, '/acceso?motivo=sesion_requerida');
        }
      }
      return next();
    }

    if (!pathname.startsWith('/api/')) {
      return next();
    }

    // 2. API Routes
    try {
      const db = await getDb();
      const cookies = parseCookies(req.headers.cookie);
      const sessionCookie = cookies[SESSION_COOKIE_NAME] || null;
      const session = await getSessionByCookie(db, config, sessionCookie);

      // Health
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true, engine: db.engine });
      }

      // Public catalog (live from master tables)
      if (pathname === '/api/catalog' && method === 'GET') {
        const [categories, products, paymentMethods] = await Promise.all([
          listCategories(db, { onlyActive: true }),
          listProducts(db, { onlyActive: true }),
          listPaymentMethods(db, { onlyActive: true }),
        ]);
        return sendJson(res, 200, { categories, products, paymentMethods });
      }

      // ----------------------------------------------------------------------
      // Auth routes
      // ----------------------------------------------------------------------
      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await registerUser(db, config, body);
        return sendJson(res, 201, result);
      }

      if (pathname === '/api/auth/verify-email' && method === 'POST') {
        const body = await readJsonBody(req);
        const result =
          body?.code !== undefined && !body?.token
            ? await verifyEmailOtp(db, body?.email, body?.code)
            : await verifyEmailToken(db, body?.token);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/resend-verification' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await resendVerificationEmail(db, config, body?.email);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await loginUser(db, config, body, {
          ip: req.socket?.remoteAddress || null,
          userAgent: req.headers['user-agent'] || null,
        });
        const isHttps =
          config.appUrl.startsWith('https://') || req.headers['x-forwarded-proto'] === 'https';
        return sendJson(
          res,
          200,
          { user: result.user },
          {
            'Set-Cookie': makeCookieHeader(
              SESSION_COOKIE_NAME,
              result.signedCookie,
              result.maxAgeSeconds,
              isHttps,
            ),
          },
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        await logoutByCookie(db, config, sessionCookie);
        const isHttps =
          config.appUrl.startsWith('https://') || req.headers['x-forwarded-proto'] === 'https';
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': makeCookieHeader(SESSION_COOKIE_NAME, '', 0, isHttps) },
        );
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        if (!session) {
          return sendJson(res, 200, { authenticated: false, user: null });
        }
        return sendJson(res, 200, {
          authenticated: true,
          user: session.user,
          expiresAt: session.expiresAt,
        });
      }

      if (pathname === '/api/auth/forgot-password' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await requestPasswordRecovery(db, config, body?.email);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/reset-password' && method === 'GET') {
        const token = urlObj.searchParams.get('token');
        const result = await checkResetToken(db, token);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/reset-password' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await resetPasswordWithToken(db, body);
        return sendJson(res, 200, result);
      }

      // ----------------------------------------------------------------------
      // Dashboard & Outbox
      // ----------------------------------------------------------------------
      if (pathname === '/api/dashboard' && method === 'GET') {
        const auth = requireModule(session, 'dashboard');
        const canSeeUsers = hasAnyModule(auth, ['usuarios']);
        const canSeeAllTransactions = hasAnyModule(auth, ['transacciones']);
        const stats = await getDashboardStats(db, auth.user, {
          canSeeAllTransactions,
          canSeeUsers,
        });
        const recentEmails = canSeeUsers
          ? await db.all(
              `SELECT id, para_email, asunto, enlace_accion, tipo, estado, error_detalle, created_at
               FROM email_outbox
               ORDER BY id DESC
               LIMIT 10`,
            )
          : [];
        return sendJson(res, 200, { stats, recentEmails });
      }

      // ----------------------------------------------------------------------
      // Users ABM (usuarios)
      // ----------------------------------------------------------------------
      if (pathname === '/api/users' && method === 'GET') {
        requireModule(session, 'usuarios');
        const search = urlObj.searchParams.get('search') || '';
        const status = urlObj.searchParams.get('status') || 'all';
        return sendJson(res, 200, { users: await listUsers(db, { search, status }) });
      }

      if (pathname === '/api/users' && method === 'POST') {
        requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await createUser(db, body);
        return sendJson(res, 201, { user });
      }

      let match = pathname.match(/^\/api\/users\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await updateUser(db, Number(match[1]), body);
        return sendJson(res, 200, { user });
      }

      if (match && method === 'DELETE') {
        requireModule(session, 'usuarios');
        const user = await softDeleteUser(db, Number(match[1]));
        return sendJson(res, 200, { user });
      }

      match = pathname.match(/^\/api\/users\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'usuarios');
        const user = await restoreUser(db, Number(match[1]));
        return sendJson(res, 200, { user });
      }

      match = pathname.match(/^\/api\/users\/(\d+)\/profile$/);
      if (match && method === 'PATCH') {
        requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await assignProfileToUser(db, Number(match[1]), body?.perfilId);
        return sendJson(res, 200, { user });
      }

      // ----------------------------------------------------------------------
      // Modules & Profiles ABM (perfiles)
      // ----------------------------------------------------------------------
      if (pathname === '/api/modules' && method === 'GET') {
        requireModule(session, ['perfiles', 'usuarios']);
        return sendJson(res, 200, { modules: await listModules(db) });
      }

      if (pathname === '/api/profiles' && method === 'GET') {
        requireModule(session, ['perfiles', 'usuarios']);
        return sendJson(res, 200, { profiles: await listProfiles(db) });
      }

      if (pathname === '/api/profiles' && method === 'POST') {
        requireModule(session, 'perfiles');
        const body = await readJsonBody(req);
        const profile = await createProfile(db, body);
        return sendJson(res, 201, { profile });
      }

      match = pathname.match(/^\/api\/profiles\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'perfiles');
        const body = await readJsonBody(req);
        const profile = await updateProfile(db, Number(match[1]), body);
        return sendJson(res, 200, { profile });
      }

      if (match && method === 'DELETE') {
        requireModule(session, 'perfiles');
        const profile = await softDeleteProfile(db, Number(match[1]));
        return sendJson(res, 200, { profile });
      }

      match = pathname.match(/^\/api\/profiles\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'perfiles');
        const profile = await restoreProfile(db, Number(match[1]));
        return sendJson(res, 200, { profile });
      }

      match = pathname.match(/^\/api\/profiles\/(\d+)\/modules$/);
      if (match && method === 'PUT') {
        requireModule(session, 'perfiles');
        const body = await readJsonBody(req);
        const profile = await setProfileModules(db, Number(match[1]), body?.moduloIds);
        return sendJson(res, 200, { profile });
      }

      // ----------------------------------------------------------------------
      // Master Tables ABM (tablas_maestras)
      // ----------------------------------------------------------------------
      if (pathname === '/api/masters/categories' && method === 'GET') {
        requireModule(session, ['tablas_maestras', 'transacciones']);
        return sendJson(res, 200, { categories: await listCategories(db) });
      }
      if (pathname === '/api/masters/categories' && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { category: await createCategory(db, body) });
      }
      match = pathname.match(/^\/api\/masters\/categories\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { category: await updateCategory(db, Number(match[1]), body) });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { category: await toggleCategoryActive(db, Number(match[1]), false) });
      }
      match = pathname.match(/^\/api\/masters\/categories\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { category: await toggleCategoryActive(db, Number(match[1]), true) });
      }

      if (pathname === '/api/masters/products' && method === 'GET') {
        requireModule(session, ['tablas_maestras', 'transacciones', 'mis_pedidos']);
        return sendJson(res, 200, { products: await listProducts(db) });
      }
      if (pathname === '/api/masters/products' && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { product: await createProduct(db, body) });
      }
      match = pathname.match(/^\/api\/masters\/products\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { product: await updateProduct(db, Number(match[1]), body) });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { product: await toggleProductActive(db, Number(match[1]), false) });
      }
      match = pathname.match(/^\/api\/masters\/products\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { product: await toggleProductActive(db, Number(match[1]), true) });
      }

      if (pathname === '/api/masters/payment-methods' && method === 'GET') {
        requireModule(session, ['tablas_maestras', 'transacciones', 'mis_pedidos']);
        return sendJson(res, 200, { paymentMethods: await listPaymentMethods(db) });
      }
      if (pathname === '/api/masters/payment-methods' && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { paymentMethod: await createPaymentMethod(db, body) });
      }
      match = pathname.match(/^\/api\/masters\/payment-methods\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { paymentMethod: await updatePaymentMethod(db, Number(match[1]), body) });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { paymentMethod: await togglePaymentMethodActive(db, Number(match[1]), false) });
      }
      match = pathname.match(/^\/api\/masters\/payment-methods\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { paymentMethod: await togglePaymentMethodActive(db, Number(match[1]), true) });
      }

      if (pathname === '/api/masters/order-statuses' && method === 'GET') {
        requireModule(session, ['tablas_maestras', 'transacciones', 'mis_pedidos']);
        return sendJson(res, 200, { orderStatuses: await listOrderStatuses(db) });
      }
      if (pathname === '/api/masters/order-statuses' && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { orderStatus: await createOrderStatus(db, body) });
      }
      match = pathname.match(/^\/api\/masters\/order-statuses\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { orderStatus: await updateOrderStatus(db, Number(match[1]), body) });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { orderStatus: await toggleOrderStatusActive(db, Number(match[1]), false) });
      }
      match = pathname.match(/^\/api\/masters\/order-statuses\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, { orderStatus: await toggleOrderStatusActive(db, Number(match[1]), true) });
      }

      // ----------------------------------------------------------------------
      // Functional Transactions & Rollback
      // ----------------------------------------------------------------------
      if (pathname === '/api/transactions' && method === 'GET') {
        const auth = requireModule(session, ['transacciones', 'mis_pedidos']);
        const hasFull = hasAnyModule(auth, ['transacciones']);
        const scope = urlObj.searchParams.get('scope') || (hasFull ? 'all' : 'mine');
        const statusCode = urlObj.searchParams.get('status') || '';
        const onlyUserId = !hasFull || scope === 'mine' ? auth.user.id : null;

        const transactions = await listTransactions(db, { onlyUserId, statusCode });
        const logs = hasFull && scope !== 'mine' ? await listTransactionLogs(db, 30) : [];
        return sendJson(res, 200, { transactions, logs });
      }

      if (pathname === '/api/transactions' && method === 'POST') {
        const auth = requireModule(session, ['transacciones', 'mis_pedidos']);
        const body = await readJsonBody(req);
        const transaction = await createOrderTransaction(db, auth.user, body, {
          allowSimulatedFailure: hasAnyModule(auth, ['transacciones']),
        });
        return sendJson(res, 201, { transaction });
      }

      match = pathname.match(/^\/api\/transactions\/(\d+)\/status$/);
      if (match && method === 'PATCH') {
        const auth = requireModule(session, 'transacciones');
        const body = await readJsonBody(req);
        const transaction = await updateOrderStatusTransaction(db, auth.user, Number(match[1]), body?.estadoId);
        return sendJson(res, 200, { transaction });
      }

      match = pathname.match(/^\/api\/transactions\/(\d+)\/rollback$/);
      if (match && method === 'POST') {
        const auth = requireModule(session, ['transacciones', 'mis_pedidos']);
        const hasFull = hasAnyModule(auth, ['transacciones']);
        const body = await readJsonBody(req);
        const transaction = await rollbackOrderTransaction(db, auth.user, Number(match[1]), body?.motivo, {
          allowOnlyOwnPending: !hasFull,
        });
        return sendJson(res, 200, { transaction });
      }

      return sendJson(res, 404, { error: 'Endpoint no encontrado.' });
    } catch (err) {
      if (err instanceof ValidationError) {
        return sendJson(res, err.status || 400, {
          error: err.message,
          field: err.field || undefined,
          code: err.code || undefined,
        });
      }
      const pgCode = err && typeof err === 'object' ? err.code : null;
      const msg = err instanceof Error ? err.message : String(err);
      if (pgCode === '23505' || msg.includes('UNIQUE constraint failed')) {
        return sendJson(res, 409, { error: 'Ya existe un registro con ese valor único.' });
      }
      if (pgCode === 'ECONNREFUSED') {
        return sendJson(res, 503, {
          error: 'No se pudo conectar con PostgreSQL. Verificá que el servicio esté activo y revisá DATABASE_URL en .env.',
        });
      }
      console.error('[API Error]', err);
      return sendJson(res, 500, { error: 'Error interno del servidor.' });
    }
  };
}
