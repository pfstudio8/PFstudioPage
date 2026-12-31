import path from 'node:path';
import { isIP } from 'node:net';
import { getSharedDatabase } from './db.mjs';
import { getEnvConfig } from './env.mjs';
import { createRateLimiter, createPostgresRateLimiter } from './rate-limit.mjs';
import { hmacSha256 } from './crypto.mjs';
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
  updateOwnProfile,
  verifyEmailOtp,
  verifyEmailToken,
} from './services/auth.service.mjs';
import {
  applyProductDiscounts,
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
  restoreUser,
  setProfileModules,
  softDeleteProfile,
  softDeleteUser,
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

const BASE_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: data:; connect-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'self'; script-src-attr 'none'; manifest-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

const SECURITY_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'X-DNS-Prefetch-Control': 'off',
  'Content-Security-Policy': BASE_CSP,
});

const MAX_REQUEST_URL_LENGTH = 2048;

const PROTECTED_PAGE_ROUTES = [
  { prefix: '/panel/usuarios', module: 'usuarios' },
  { prefix: '/panel/perfiles', module: 'perfiles' },
  { prefix: '/panel/productos', module: 'tablas_maestras' },
  { prefix: '/panel/maestros', module: 'tablas_maestras' },
  { prefix: '/panel/transacciones', module: 'transacciones' },
  { prefix: '/panel/mis-pedidos', module: 'mis_pedidos' },
  { prefix: '/panel', module: 'dashboard' },
  { prefix: '/mi-perfil', authOnly: true },
  { prefix: '/mis-pedidos', authOnly: true },
];

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function readSessionCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string') return null;
  let token = null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0 || part.slice(0,idx).trim() !== SESSION_COOKIE_NAME) continue;
    if (token !== null) return null; // reject ambiguous duplicate session cookies
    try {
      token = decodeURIComponent(part.slice(idx+1).trim());
    } catch { return null; }
    if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/i.test(token)) return null;
  }
  return token;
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

function isRequestHttps(req, config) {
  if (config.appUrl.startsWith('https://')) return true;
  if (!config.trustProxy) return false;
  const rawProto = req.headers['x-forwarded-proto'];
  if (typeof rawProto !== 'string') return false;
  const firstProto = rawProto.split(',')[0].trim().toLowerCase();
  return firstProto === 'https';
}

export function buildSecurityHeaders(req, config) {
  if (!isRequestHttps(req, config)) {
    return config.isProduction ? { ...SECURITY_HEADERS, 'Content-Security-Policy': BASE_CSP.replace("script-src 'self' 'unsafe-inline'", "script-src 'self'") } : SECURITY_HEADERS;
  }
  return {
    ...SECURITY_HEADERS,
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'Content-Security-Policy': config.isProduction
      ? `${BASE_CSP.replace("script-src 'self' 'unsafe-inline'", "script-src 'self'")}; upgrade-insecure-requests`
      : BASE_CSP,
  };
}

const responseSecHeaders = new WeakMap();

export function getResponseSecurityHeaders(res) {
  return responseSecHeaders.get(res);
}

function sendJson(res, status, data, extraHeaders = {}) {
  const baseHeaders = responseSecHeaders.get(res) || SECURITY_HEADERS;
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...baseHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendRedirect(res, location) {
  const baseHeaders = responseSecHeaders.get(res) || SECURITY_HEADERS;
  res.writeHead(302, {
    ...baseHeaders,
    Location: location,
    'Cache-Control': 'no-store',
  });
  res.end();
}

function parseRequestUrlSafe(req) {
  try {
    const host =
      typeof req.headers?.host === 'string' && req.headers.host.trim()
        ? req.headers.host.trim()
        : 'localhost';
    const rawUrl = typeof req.url === 'string' && req.url.length > 0 ? req.url : '/';
    if (!rawUrl.startsWith('/') || rawUrl.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(rawUrl)) {
      return null;
    }
    return new URL(rawUrl, `http://${host}`);
  } catch {
    return null;
  }
}

function assertSameOriginCsrf(req, config) {
  const secFetchSite =
    typeof req.headers['sec-fetch-site'] === 'string'
      ? req.headers['sec-fetch-site'].trim().toLowerCase()
      : '';
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    throw new ValidationError('Solicitud bloqueada por protección CSRF (Sec-Fetch-Site).', 403);
  }

  const allowedOrigins = new Set();
  const appIsHttps = config.appUrl.startsWith('https://');
  try {
    allowedOrigins.add(new URL(config.appUrl).origin);
  } catch {
    // Ignore malformed appUrl
  }
  if (!config.isProduction) {
    const reqHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
    if (reqHost) {
      if (!appIsHttps) {
        allowedOrigins.add(`http://${reqHost}`);
      }
      allowedOrigins.add(`https://${reqHost}`);
    }
  }

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      throw new ValidationError('Origen de solicitud no permitido (protección CSRF).', 403);
    }
    return;
  }

  const referer = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowedOrigins.has(refOrigin)) {
        throw new ValidationError('Referer de solicitud no permitido (protección CSRF).', 403);
      }
      return;
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError('Referer de solicitud inválido (protección CSRF).', 403);
    }
  }

  // Fail closed in production when a cookie-authenticated mutation arrives without Origin/Referer
  if (config.isProduction && req.headers.cookie) {
    const xrw =
      typeof req.headers['x-requested-with'] === 'string'
        ? req.headers['x-requested-with'].trim().toLowerCase()
        : '';
    if (secFetchSite !== 'same-origin' && xrw !== 'xmlhttprequest') {
      throw new ValidationError(
        'Falta verificación de origen en solicitud con sesión activa (protección CSRF).',
        403,
      );
    }
  }
}

async function readJsonBody(req, { maxBytes = 512 * 1024 } = {}) {
  const declaredLength = req.headers['content-length'];
  if (declaredLength !== undefined && Number(declaredLength) > maxBytes) {
    throw new ValidationError('El cuerpo de la solicitud supera el tamaño máximo permitido.', 413);
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      throw new ValidationError('El cuerpo de la solicitud supera el tamaño máximo permitido.', 413);
    }
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};

  const contentType =
    typeof req.headers['content-type'] === 'string'
      ? req.headers['content-type'].split(';')[0].trim().toLowerCase()
      : '';
  if (contentType !== 'application/json') {
    throw new ValidationError(
      'El encabezado Content-Type debe ser application/json.',
      415,
    );
  }

  try {
    const parsed = JSON.parse(raw, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new Error('Propiedad reservada');
      return value;
    });
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Se requiere un objeto JSON');
    return parsed;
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
  if (auth.user.perfil?.codigo !== 'admin' || !hasAnyModule(auth, list)) {
    throw new ValidationError(
      'Tu perfil no tiene permisos asignados para acceder a este módulo.',
      403,
    );
  }
  return auth;
}

function normalizePath(pathname) {
  const collapsed = path.posix.normalize(pathname.replace(/\/+/g, '/'));
  if (collapsed.length > 1 && collapsed.endsWith('/')) {
    return collapsed.slice(0, -1);
  }
  return collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
}

function stripHtmlSuffix(pathname) {
  let clean = normalizePath(pathname);
  const lower = clean.toLowerCase();
  if (lower.endsWith('/index.html')) {
    clean = clean.slice(0, -'/index.html'.length) || '/';
  } else if (lower.endsWith('.html')) {
    clean = clean.slice(0, -'.html'.length) || '/';
  } else if (lower.endsWith('.htm')) {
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

export function matchProtectedPage(pathname) {
  const cleanLower = stripHtmlSuffix(pathname).toLowerCase();
  for (const rule of PROTECTED_PAGE_ROUTES) {
    if (
      cleanLower === rule.prefix ||
      (rule.prefix !== '/panel' && cleanLower.startsWith(`${rule.prefix}/`))
    ) {
      return rule;
    }
  }
  if (cleanLower.startsWith('/panel/')) {
    return { prefix: '/panel', module: 'dashboard' };
  }
  return null;
}

function getFallbackRouteForSession(session, deniedPathname) {
  const deniedLower = deniedPathname.toLowerCase();
  const mods = session?.user?.modulos || [];
  const dashboardMod = mods.find((m) => m.codigo === 'dashboard');
  if (dashboardMod && normalizePath(dashboardMod.ruta).toLowerCase() !== deniedLower) {
    return dashboardMod.ruta;
  }
  const otherMod = mods.find((m) => normalizePath(m.ruta).toLowerCase() !== deniedLower);
  return otherMod ? otherMod.ruta : '/';
}

function getClientIp(req, config) {
  if (config.trustProxy) {
    if (config.trustCloudflare) {
      const cfIp = req.headers['cf-connecting-ip'];
      if (typeof cfIp === 'string' && isIP(cfIp.trim())) {
        return cfIp.trim();
      }
    }
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const parts = xff
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        // Pick rightmost untrusted hop added by our trusted proxy (immune to client-prepended XFF spoofing)
        const hops = Math.max(1, Number(config.trustProxyHops) || 1);
        const idx = Math.max(0, parts.length - hops);
        if (isIP(parts[idx]) && parts.length >= hops) return parts[idx];
      }
    }
  }
  return String(req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function createAppMiddleware({ db: customDb = null, envOverrides = {} } = {}) {
  const config = getEnvConfig(envOverrides);
  const getDb = async () => (customDb ? customDb : getSharedDatabase(envOverrides));
  const rateLimiter = createRateLimiter();
  const sharedRateLimiter = createPostgresRateLimiter();

  async function consumeRate(db, key, limits) {
    if (config.disableRateLimit) return;
    rateLimiter.consume(key, limits);
    if (db?.engine === 'postgresql') {
      await sharedRateLimiter.consume(db, hmacSha256('rate:' + key, config.sessionSecret), limits);
    }
  }

  function enforceRateLimit(req, bucketName, limits, db = null) {
    return consumeRate(db, `${bucketName}:${getClientIp(req, config)}`, limits);
  }

  function enforceAccountRateLimit(db, bucketName, rawEmail, limits) {
    if (typeof rawEmail !== 'string' || rawEmail.length > 160) return;
    const key = rawEmail.trim().toLowerCase();
    if (!key || !key.includes('@')) return;
    return consumeRate(db, `${bucketName}:acct:${key}`, limits);
  }

  return async function appMiddleware(req, res, next) {
    const secHeaders = buildSecurityHeaders(req, config);
    responseSecHeaders.set(res, secHeaders);

    if (typeof req.url === 'string' && req.url.length > MAX_REQUEST_URL_LENGTH) {
      res.writeHead(414, {
        ...secHeaders,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('URL demasiado extensa');
      return;
    }

    const urlObj = parseRequestUrlSafe(req);
    if (!urlObj) {
      return sendJson(res, 400, { error: 'Solicitud HTTP inválida.' });
    }

    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(urlObj.pathname);
    } catch {
      res.writeHead(400, {
        ...secHeaders,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Ruta inválida');
      return;
    }

    if (/[\u0000-\u001f\u007f\\]/.test(decodedPathname)) {
      res.writeHead(400, {
        ...secHeaders,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end('Ruta inválida');
      return;
    }

    const pathname = normalizePath(decodedPathname);
    const method = (req.method || 'GET').toUpperCase();

    // 1. Server-side route protection for /panel* HTML pages (canonical decoded, case-insensitive, all methods)
    if (!pathname.toLowerCase().startsWith('/api/') && isHtmlPageRequest(pathname)) {
      const rule = matchProtectedPage(pathname);
      if (rule) {
        if (method !== 'GET' && method !== 'HEAD') {
          res.writeHead(405, {
            ...secHeaders,
            'Content-Type': 'text/plain; charset=utf-8',
            Allow: 'GET, HEAD',
          });
          res.end('Método no permitido');
          return;
        }
        try {
          const db = await getDb();
          const session = await getSessionByCookie(db, config, readSessionCookie(req.headers.cookie));

          if (!session) {
            const safeNext = stripHtmlSuffix(pathname) + urlObj.search;
            const nextParam = encodeURIComponent(safeNext);
            return sendRedirect(res, `/acceso?next=${nextParam}&motivo=sesion_requerida`);
          }

          if (
            !rule.authOnly &&
            (session.user.perfil?.codigo !== 'admin' || !hasAnyModule(session, [rule.module]))
          ) {
            const fallback =
              session.user.perfil?.codigo === 'admin'
                ? getFallbackRouteForSession(session, stripHtmlSuffix(pathname))
                : '/';
            return sendRedirect(
              res,
              `${fallback}?acceso_denegado=${encodeURIComponent(rule.module)}`,
            );
          }
        } catch (err) {
          console.error('[Page Guard Error]');
          return sendRedirect(res, '/acceso?motivo=sesion_requerida');
        }
      }
      return next();
    }

    if (!pathname.startsWith('/api/')) {
      return next();
    }

    // Reject cross-origin CORS preflights cleanly with no Access-Control-Allow-Origin
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        ...secHeaders,
        'Cache-Control': 'no-store',
      });
      res.end();
      return;
    }

    // 2. API Routes
    try {
      // General API flood protection BEFORE DB/session lookup
      await enforceRateLimit(req, 'api:global', { max: 120, windowMs: 60 * 1000 });

      if (MUTATING_METHODS.has(method)) {
        assertSameOriginCsrf(req, config);
      }

      // Health (lightweight, no DB/session hit needed)
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, { ok: true });
      }

      const db = await getDb();

      // Public catalog (live from master tables — no session lookup needed)
      if (pathname === '/api/catalog' && method === 'GET') {
        const [categories, products, paymentMethods] = await Promise.all([
          listCategories(db, { onlyActive: true }),
          listProducts(db, { onlyActive: true }),
          listPaymentMethods(db, { onlyActive: true }),
        ]);
        return sendJson(res, 200, { categories, products, paymentMethods });
      }

      const sessionCookie = readSessionCookie(req.headers.cookie);
      let cachedSession;
      const getSession = async () => {
        if (cachedSession === undefined) {
          cachedSession = await getSessionByCookie(db, config, sessionCookie);
        }
        return cachedSession;
      };

      // ----------------------------------------------------------------------
      // Auth routes
      // ----------------------------------------------------------------------
      if (pathname === '/api/auth/register' && method === 'POST') {
        await enforceRateLimit(req, 'auth:register', { max: 15, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        await enforceAccountRateLimit(db, 'auth:register', body?.email, { max: 5, windowMs: 15 * 60 * 1000 });
        const result = await registerUser(db, config, body);
        return sendJson(res, 201, result);
      }

      if (pathname === '/api/auth/verify-email' && method === 'POST') {
        await enforceRateLimit(req, 'auth:verify', { max: 20, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        if (body?.code !== undefined && !body?.token) await enforceAccountRateLimit(db, 'auth:verify', body?.email, { max: 10, windowMs: 15 * 60 * 1000 });
        const verifyMeta = {
          ip: getClientIp(req, config),
          userAgent: req.headers['user-agent'] || null,
          previousSessionCookie: sessionCookie,
          rememberMe: true,
        };
        const result =
          body?.code !== undefined && !body?.token
            ? await verifyEmailOtp(db, body?.email, body?.code, config, verifyMeta)
            : await verifyEmailToken(db, body?.token, config, verifyMeta);
        const extraHeaders = {};
        if (result.signedCookie && result.maxAgeSeconds) {
          const isHttps = isRequestHttps(req, config);
          extraHeaders['Set-Cookie'] = makeCookieHeader(
            SESSION_COOKIE_NAME,
            result.signedCookie,
            result.maxAgeSeconds,
            isHttps,
          );
        }
        return sendJson(
          res,
          200,
          {
            verified: result.verified,
            email: result.email,
            nombre: result.nombre,
            ...(result.user ? { user: result.user } : {}),
          },
          extraHeaders,
        );
      }

      if (pathname === '/api/auth/resend-verification' && method === 'POST') {
        await enforceRateLimit(req, 'auth:resend', { max: 8, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        await enforceAccountRateLimit(db, 'auth:resend', body?.email, { max: 5, windowMs: 15 * 60 * 1000 });
        const result = await resendVerificationEmail(db, config, body?.email);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        await enforceRateLimit(req, 'auth:login', { max: 10, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        await enforceAccountRateLimit(db, 'auth:login', body?.email, { max: 20, windowMs: 15 * 60 * 1000 });
        const result = await loginUser(db, config, body, {
          ip: getClientIp(req, config),
          userAgent: req.headers['user-agent'] || null,
          previousSessionCookie: sessionCookie,
        });
        const isHttps = isRequestHttps(req, config);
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
        const isHttps = isRequestHttps(req, config);
        const clearCookie = makeCookieHeader(SESSION_COOKIE_NAME, '', 0, isHttps);
        try {
          await logoutByCookie(db, config, sessionCookie);
        } catch (logoutErr) {
          console.error('[Logout DB Error]', logoutErr?.code || logoutErr?.name || 'Error');
          return sendJson(
            res,
            500,
            { error: 'No se pudo revocar la sesión en el servidor.' },
            { 'Set-Cookie': clearCookie },
          );
        }
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearCookie });
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const session = await getSession();
        if (!session) {
          return sendJson(res, 200, { authenticated: false, user: null });
        }
        return sendJson(res, 200, {
          authenticated: true,
          user: session.user,
          expiresAt: session.expiresAt,
        });
      }

      if (pathname === '/api/auth/me' && method === 'PATCH') {
        await enforceRateLimit(req, 'auth:profile', { max: 20, windowMs: 15 * 60 * 1000 }, db);
        const auth = requireAuth(await getSession());
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        const result = await updateOwnProfile(db, auth, body);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/forgot-password' && method === 'POST') {
        await enforceRateLimit(req, 'auth:forgot', { max: 8, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        await enforceAccountRateLimit(db, 'auth:forgot', body?.email, { max: 5, windowMs: 15 * 60 * 1000 });
        const result = await requestPasswordRecovery(db, config, body?.email);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/reset-password/verify' && method === 'POST') {
        await enforceRateLimit(req, 'auth:reset', { max: 15, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        const result = await checkResetToken(db, body?.token);
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/auth/reset-password' && method === 'POST') {
        await enforceRateLimit(req, 'auth:reset', { max: 15, windowMs: 15 * 60 * 1000 }, db);
        const body = await readJsonBody(req, { maxBytes: 16 * 1024 });
        const result = await resetPasswordWithToken(db, body);
        return sendJson(res, 200, result);
      }

      const session = await getSession();

      // ----------------------------------------------------------------------
      // Dashboard & Redacted Outbox Metadata
      // ----------------------------------------------------------------------
      if (pathname === '/api/dashboard' && method === 'GET') {
        const auth = requireModule(session, 'dashboard');
        const canSeeUsers = hasAnyModule(auth, ['usuarios']);
        const canSeeAllTransactions = hasAnyModule(auth, ['transacciones']);
        const stats = await getDashboardStats(db, auth.user, {
          canSeeAllTransactions,
          canSeeUsers,
        });
        // Never expose enlace_accion or raw SMTP error_detalle in dashboard responses
        const recentEmails = canSeeUsers
          ? await db.all(
              `SELECT id, para_email, asunto, tipo, estado, created_at
               FROM email_outbox
               ORDER BY id DESC
               LIMIT 10`,
            )
          : [];
        return sendJson(res, 200, { stats, recentEmails });
      }

      // ----------------------------------------------------------------------
      // Users ABM (usuarios) — Exclusive to Sole Admin
      // ----------------------------------------------------------------------
      if (pathname === '/api/users' && method === 'GET') {
        requireModule(session, 'usuarios');
        const search = urlObj.searchParams.get('search') || '';
        const status = urlObj.searchParams.get('status') || 'all';
        return sendJson(res, 200, { users: await listUsers(db, { search, status }) });
      }

      if (pathname === '/api/users' && method === 'POST') {
        const auth = requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await createUser(db, body, auth.user);
        return sendJson(res, 201, { user });
      }

      let match = pathname.match(/^\/api\/users\/(\d+)$/);
      if (match && method === 'PUT') {
        const auth = requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await updateUser(db, Number(match[1]), body, auth.user);
        return sendJson(res, 200, { user });
      }

      if (match && method === 'DELETE') {
        const auth = requireModule(session, 'usuarios');
        const user = await softDeleteUser(db, Number(match[1]), auth.user);
        return sendJson(res, 200, { user });
      }

      match = pathname.match(/^\/api\/users\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        const auth = requireModule(session, 'usuarios');
        const user = await restoreUser(db, Number(match[1]), auth.user);
        return sendJson(res, 200, { user });
      }

      match = pathname.match(/^\/api\/users\/(\d+)\/profile$/);
      if (match && method === 'PATCH') {
        const auth = requireModule(session, 'usuarios');
        const body = await readJsonBody(req);
        const user = await assignProfileToUser(db, Number(match[1]), body?.perfilId, auth.user);
        return sendJson(res, 200, { user });
      }

      // ----------------------------------------------------------------------
      // Modules & Profiles ABM (perfiles) — Exclusive to Sole Admin, Two-Role Model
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
        const auth = requireModule(session, 'perfiles');
        const body = await readJsonBody(req);
        const profile = await createProfile(db, body, auth.user);
        return sendJson(res, 201, { profile });
      }

      match = pathname.match(/^\/api\/profiles\/(\d+)$/);
      if (match && method === 'DELETE') {
        const auth = requireModule(session, 'perfiles');
        const profile = await softDeleteProfile(db, Number(match[1]), auth.user);
        return sendJson(res, 200, { profile });
      }

      match = pathname.match(/^\/api\/profiles\/(\d+)\/modules$/);
      if (match && method === 'PUT') {
        const auth = requireModule(session, 'perfiles');
        const body = await readJsonBody(req);
        const profile = await setProfileModules(db, Number(match[1]), body?.moduloIds, auth.user);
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
        return sendJson(res, 200, {
          category: await toggleCategoryActive(db, Number(match[1]), false),
        });
      }
      match = pathname.match(/^\/api\/masters\/categories\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          category: await toggleCategoryActive(db, Number(match[1]), true),
        });
      }

      if (pathname === '/api/masters/products' && method === 'GET') {
        const auth = requireModule(session, ['tablas_maestras', 'transacciones']);
        const onlyActive = !hasAnyModule(auth, ['tablas_maestras']);
        return sendJson(res, 200, { products: await listProducts(db, { onlyActive }) });
      }
      if (pathname === '/api/masters/products' && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 201, { product: await createProduct(db, body) });
      }
      if (pathname === '/api/masters/products/discounts' && method === 'PATCH') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { products: await applyProductDiscounts(db, body) });
      }
      match = pathname.match(/^\/api\/masters\/products\/(\d+)$/);
      if (match && method === 'PUT') {
        requireModule(session, 'tablas_maestras');
        const body = await readJsonBody(req);
        return sendJson(res, 200, { product: await updateProduct(db, Number(match[1]), body) });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          product: await toggleProductActive(db, Number(match[1]), false),
        });
      }
      match = pathname.match(/^\/api\/masters\/products\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          product: await toggleProductActive(db, Number(match[1]), true),
        });
      }

      if (pathname === '/api/masters/payment-methods' && method === 'GET') {
        const auth = requireModule(session, ['tablas_maestras', 'transacciones']);
        const onlyActive = !hasAnyModule(auth, ['tablas_maestras']);
        return sendJson(res, 200, {
          paymentMethods: await listPaymentMethods(db, { onlyActive }),
        });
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
        return sendJson(res, 200, {
          paymentMethod: await updatePaymentMethod(db, Number(match[1]), body),
        });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          paymentMethod: await togglePaymentMethodActive(db, Number(match[1]), false),
        });
      }
      match = pathname.match(/^\/api\/masters\/payment-methods\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          paymentMethod: await togglePaymentMethodActive(db, Number(match[1]), true),
        });
      }

      if (pathname === '/api/masters/order-statuses' && method === 'GET') {
        const auth = requireModule(session, ['tablas_maestras', 'transacciones']);
        const onlyActive = !hasAnyModule(auth, ['tablas_maestras']);
        return sendJson(res, 200, {
          orderStatuses: await listOrderStatuses(db, { onlyActive }),
        });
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
        return sendJson(res, 200, {
          orderStatus: await updateOrderStatus(db, Number(match[1]), body),
        });
      }
      if (match && method === 'DELETE') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          orderStatus: await toggleOrderStatusActive(db, Number(match[1]), false),
        });
      }
      match = pathname.match(/^\/api\/masters\/order-statuses\/(\d+)\/restore$/);
      if (match && method === 'POST') {
        requireModule(session, 'tablas_maestras');
        return sendJson(res, 200, {
          orderStatus: await toggleOrderStatusActive(db, Number(match[1]), true),
        });
      }

      // ----------------------------------------------------------------------
      // Functional Transactions & Rollback
      // ----------------------------------------------------------------------
      if (pathname === '/api/transactions' && method === 'GET') {
        const auth = requireAuth(session);
        const hasFull = hasAnyModule(auth, ['transacciones']);
        const scope = urlObj.searchParams.get('scope') || (hasFull ? 'all' : 'mine');
        const statusCode = urlObj.searchParams.get('status') || '';
        const onlyUserId = !hasFull || scope === 'mine' ? auth.user.id : null;

        const transactions = await listTransactions(db, { onlyUserId, statusCode });
        const logs = hasFull && scope !== 'mine' ? await listTransactionLogs(db, 30) : [];
        return sendJson(res, 200, { transactions, logs });
      }

      if (pathname === '/api/transactions/whatsapp' && method === 'POST') {
        await enforceRateLimit(req, 'transactions:write', { max: 40, windowMs: 15 * 60 * 1000 }, db);
        const auth = requireAuth(session);
        const body = await readJsonBody(req);
        await consumeRate(db, `checkout:user:${auth.user.id}`, { max: 15, windowMs: 15 * 60 * 1000 });
        const transaction = await createOrderTransaction(db, auth.user, body, { whatsappRequest: true });
        return sendJson(res, 201, { transaction });
      }

      match = pathname.match(/^\/api\/transactions\/(\d+)\/confirm$/);
      if (match && method === 'POST') {
        const auth = requireModule(session, 'transacciones');
        const transaction = await updateOrderStatusTransaction(db, auth.user, Number(match[1]), null, {
          confirmRequest: true,
        });
        return sendJson(res, 200, { transaction });
      }

      if (pathname === '/api/transactions' && method === 'POST') {
        await enforceRateLimit(req, 'transactions:write', { max: 40, windowMs: 15 * 60 * 1000 }, db);
        const auth = requireModule(session, 'transacciones');
        const body = await readJsonBody(req);
        const transaction = await createOrderTransaction(db, auth.user, body, {
          allowSimulatedFailure: !config.isProduction && config.disableRateLimit,
        });
        return sendJson(res, 201, { transaction });
      }

      match = pathname.match(/^\/api\/transactions\/(\d+)\/status$/);
      if (match && method === 'PATCH') {
        const auth = requireModule(session, 'transacciones');
        const body = await readJsonBody(req);
        const transaction = await updateOrderStatusTransaction(
          db,
          auth.user,
          Number(match[1]),
          body?.estadoId,
        );
        return sendJson(res, 200, { transaction });
      }

      match = pathname.match(/^\/api\/transactions\/(\d+)\/rollback$/);
      if (match && method === 'POST') {
        await enforceRateLimit(req, 'transactions:write', { max: 40, windowMs: 15 * 60 * 1000 }, db);
        const auth = requireAuth(session);
        const hasFull = hasAnyModule(auth, ['transacciones']);
        const body = await readJsonBody(req);
        const transaction = await rollbackOrderTransaction(
          db,
          auth.user,
          Number(match[1]),
          body?.motivo,
          { allowOnlyOwnPending: !hasFull },
        );
        return sendJson(res, 200, { transaction });
      }

      return sendJson(res, 404, { error: 'Endpoint no encontrado.' });
    } catch (err) {
      if (err instanceof ValidationError) {
        const extraHeaders = err.retryAfter ? { 'Retry-After': String(err.retryAfter) } : {};
        return sendJson(
          res,
          err.status || 400,
          {
            error: err.message,
            field: err.field || undefined,
            code: err.code || undefined,
          },
          extraHeaders,
        );
      }
      const pgCode = err && typeof err === 'object' ? err.code : null;
      const msg = err instanceof Error ? err.message : String(err);
      if (pgCode === '23505' || msg.includes('UNIQUE constraint failed')) {
        return sendJson(res, 409, { error: 'Ya existe un registro con ese valor único.' });
      }
      if (pgCode === 'ECONNREFUSED') {
        console.error('[DB Connection Refused]');
        return sendJson(res, 503, {
          error: 'Servicio temporalmente no disponible. Intentá nuevamente en unos momentos.',
        });
      }
      console.error('[API Error]');
      return sendJson(res, 500, { error: 'Error interno del servidor.' });
    }
  };
}
