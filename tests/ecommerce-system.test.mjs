import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createDatabase, translateSqlForPg, buildPostgresPoolOptions } from '../server/db.mjs';
import pg from 'pg';
import { getEnvConfig, SOLE_ADMIN_EMAIL } from '../server/env.mjs';
import { dispatchEmail } from '../server/mailer.mjs';
import { createProductionServer, staticHtmlSecurityHeaders } from '../server/start.mjs';
import { createRateLimiter } from '../server/rate-limit.mjs';
import { validateSafeImageUrl, validateNumberRange } from '../server/validation.mjs';
import { signValue, verifySignedValue } from '../server/crypto.mjs';
import crypto from 'node:crypto';

const TEST_ENV = {
  APP_URL: 'http://localhost:4321',
  SESSION_SECRET: 'test_super_secret_key_for_pfstudio_verification_suite_123456',
  ADMIN_DEFAULT_NAME: 'Admin Principal',
  ADMIN_DEFAULT_EMAIL: SOLE_ADMIN_EMAIL,
  ADMIN_DEFAULT_PASSWORD: 'Admin123!Test',
  ALLOW_DEV_EMAIL_PREVIEW: 'true',
  DISABLE_RATE_LIMIT: 'true',
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
};

let db;
let server;
let baseUrl;

async function httpReq(urlPath, { method = 'GET', json, cookie = '', headers: extraHeaders = {}, rawBody } = {}) {
  const headers = { ...extraHeaders };
  if (cookie) headers.Cookie = cookie;
  let body = rawBody;
  if (json !== undefined) {
    if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body,
    redirect: 'manual',
  });
  const setCookie = res.headers.get('set-cookie') || '';
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return {
    status: res.status,
    headers: res.headers,
    setCookie,
    cookiePair: setCookie ? setCookie.split(';')[0] : '',
    data,
  };
}

function extractTokenFromUrl(urlStr) {
  const u = new URL(urlStr);
  return u.searchParams.get('token');
}

describe('PFstudio E-commerce — Suite completa de requisitos y casos borde', () => {
  before(async () => {
    db = await createDatabase(':memory:', TEST_ENV);
    server = createProductionServer({
      db,
      envOverrides: TEST_ENV,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });

  it('1. Crea la totalidad de tablas intervinientes (15), módulos establecidos (6) y hash scrypt de contraseña', () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name);

    const expectedTables = [
      'perfiles',
      'modulos',
      'perfil_modulos',
      'usuarios',
      'sesiones',
      'email_tokens',
      'email_outbox',
      'categorias',
      'productos',
      'producto_variantes',
      'metodos_pago',
      'estados_pedido',
      'pedidos',
      'pedido_items',
      'transaccion_logs',
    ];
    for (const tbl of expectedTables) {
      assert.ok(tables.includes(tbl), `Falta la tabla requerida: ${tbl}`);
    }

    const modCount = db.prepare('SELECT COUNT(*) as c FROM modulos WHERE activo = 1').get().c;
    assert.equal(modCount, 6);

    const admin = db
      .prepare('SELECT password_hash FROM usuarios WHERE email = ?')
      .get(TEST_ENV.ADMIN_DEFAULT_EMAIL);
    assert.ok(admin.password_hash.startsWith('scrypt$'), 'La contraseña debe usar hash scrypt');
    assert.notEqual(admin.password_hash, TEST_ENV.ADMIN_DEFAULT_PASSWORD);
  });

  it('2. Valida campos requeridos, formatos, coincidencia de contraseñas y unicidad en registro', async () => {
    // Empty required fields
    let res = await httpReq('/api/auth/register', { method: 'POST', json: {} });
    assert.equal(res.status, 400);

    // Invalid email format
    res = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Lucia Perez',
        email: 'correo-invalido',
        password: 'Password1!',
        confirmPassword: 'Password1!',
      },
    });
    assert.equal(res.status, 400);

    // Invalid phone format
    res = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Lucia Perez',
        email: 'lucia@test.com',
        whatsapp: 'abc-invalido',
        password: 'Password1!',
        confirmPassword: 'Password1!',
      },
    });
    assert.equal(res.status, 400);

    // Mismatched passwords
    res = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Lucia Perez',
        email: 'lucia@test.com',
        password: 'Password1!',
        confirmPassword: 'Password2!',
      },
    });
    assert.equal(res.status, 400);
    assert.match(res.data.error, /no coinciden/i);

    // Duplicate email (existing admin)
    res = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Otro Admin',
        email: TEST_ENV.ADMIN_DEFAULT_EMAIL,
        password: 'Password1!',
        confirmPassword: 'Password1!',
      },
    });
    assert.equal(res.status, 409);
  });

  let clientCookie = '';

  it('3. Registro con verificación por correo, bloqueo previo, validación de contraseña en login y manejo de sesiones', async () => {
    // Register valid user
    const reg = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Lucia Gomez',
        email: 'lucia@pfstudio.test',
        whatsapp: '+54 9 11 5555-1234',
        password: 'ClaveSegura1!',
        confirmPassword: 'ClaveSegura1!',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.verificationRequired, true);
    assert.ok(reg.data.emailDelivery.previewUrl, 'Debe generar enlace de verificación de email');

    // Attempt login BEFORE email verification -> 403 EMAIL_NOT_VERIFIED
    const preVerifyLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'ClaveSegura1!' },
    });
    assert.equal(preVerifyLogin.status, 403);
    assert.equal(preVerifyLogin.data.code, 'EMAIL_NOT_VERIFIED');

    // Verify email with token from email
    const token = extractTokenFromUrl(reg.data.emailDelivery.previewUrl);
    const verifyRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { token },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.verified, true);

    // Reusing verification token fails
    const reuseRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { token },
    });
    assert.equal(reuseRes.status, 400);

    // Login with INVALID password -> 401 with clear message
    const badLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'Incorrecta9!' },
    });
    assert.equal(badLogin.status, 401);
    assert.match(badLogin.data.error, /contraseña.*inválida/i);
    const unknownLogin = await httpReq('/api/auth/login', {method:'POST',json:{email:'unknown-security@pfstudio.test',password:'Incorrecta9!'}});
    assert.equal(unknownLogin.status, badLogin.status);
    assert.deepEqual(unknownLogin.data, badLogin.data);

    // Login with VALID password -> 200 + HttpOnly cookie
    const okLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'ClaveSegura1!' },
    });
    assert.equal(okLogin.status, 200);
    assert.ok(okLogin.setCookie.includes('HttpOnly'));
    assert.equal(okLogin.data.user.nombre, 'Lucia Gomez');
    assert.equal(okLogin.data.user.perfil.codigo, 'cliente');
    clientCookie = okLogin.cookiePair;

    // Session verification via /api/auth/me
    const me = await httpReq('/api/auth/me', { cookie: clientCookie });
    assert.equal(me.status, 200);
    assert.equal(me.data.authenticated, true);
    assert.equal(me.data.user.email, 'lucia@pfstudio.test');
  });

  it('4. Recuperación de contraseña por email revoca sesiones previas y permite login con nueva clave', async () => {
    const reqReset = await httpReq('/api/auth/forgot-password', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test' },
    });
    assert.equal(reqReset.status, 200);
    assert.ok(reqReset.data.emailDelivery?.previewUrl);

    const resetToken = extractTokenFromUrl(reqReset.data.emailDelivery.previewUrl);

    // GET /api/auth/reset-password?token=... was removed to avoid leaking tokens in query strings
    const legacyGetCheck = await httpReq(`/api/auth/reset-password?token=${encodeURIComponent(resetToken)}`);
    assert.equal(legacyGetCheck.status, 404);

    const check = await httpReq('/api/auth/reset-password/verify', {
      method: 'POST',
      json: { token: resetToken },
    });
    assert.equal(check.status, 200);
    assert.equal(check.data.valid, true);

    const doReset = await httpReq('/api/auth/reset-password', {
      method: 'POST',
      json: {
        token: resetToken,
        password: 'NuevaClave2026#',
        confirmPassword: 'NuevaClave2026#',
      },
    });
    assert.equal(doReset.status, 200);
    assert.equal(doReset.data.reset, true);

    // Old session should be revoked
    const oldMe = await httpReq('/api/auth/me', { cookie: clientCookie });
    assert.equal(oldMe.data.authenticated, false);

    // Old password rejected, new password accepted
    const oldPwd = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'ClaveSegura1!' },
    });
    assert.equal(oldPwd.status, 401);

    const newPwd = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'NuevaClave2026#' },
    });
    assert.equal(newPwd.status, 200);
    clientCookie = newPwd.cookiePair;
  });

  it('5. Redirección sin sesión activa y validación de rutas/APIs según el perfil', async () => {
    // Unauthenticated access to /panel -> 302 redirect to /acceso
    const unauthPanel = await httpReq('/panel');
    assert.equal(unauthPanel.status, 302);
    assert.match(unauthPanel.headers.get('location') || '', /^\/acceso\?.*motivo=sesion_requerida/);

    const unauthUsersPage = await httpReq('/panel/usuarios');
    assert.equal(unauthUsersPage.status, 302);

    // Unauthenticated API access -> 401
    const unauthApi = await httpReq('/api/users');
    assert.equal(unauthApi.status, 401);

    // Cliente user cannot access ANY /panel* page (redirects to /) or admin APIs (403)
    const clientPanelPage = await httpReq('/panel', { cookie: clientCookie });
    assert.equal(clientPanelPage.status, 302);
    assert.equal(clientPanelPage.headers.get('location'), '/?acceso_denegado=dashboard');

    const clientUsersPage = await httpReq('/panel/usuarios', { cookie: clientCookie });
    assert.equal(clientUsersPage.status, 302);
    assert.equal(clientUsersPage.headers.get('location'), '/?acceso_denegado=usuarios');

    const clientMisPedidosPage = await httpReq('/panel/mis-pedidos', { cookie: clientCookie });
    assert.equal(clientMisPedidosPage.status, 302);
    assert.equal(clientMisPedidosPage.headers.get('location'), '/?acceso_denegado=mis_pedidos');

    const clientUsersApi = await httpReq('/api/users', { cookie: clientCookie });
    assert.equal(clientUsersApi.status, 403);

    const clientDashApi = await httpReq('/api/dashboard', { cookie: clientCookie });
    assert.equal(clientDashApi.status, 403);

    // Cliente user CAN still access own orders API (/api/transactions?scope=mine) and public /api/catalog
    const clientTxApi = await httpReq('/api/transactions?scope=mine', { cookie: clientCookie });
    assert.equal(clientTxApi.status, 200);
    assert.equal((await httpReq('/api/catalog')).status, 200);
  });

  let adminCookie = '';

  it('6. Protección estricta del único administrador existente, ABM de usuarios con baja lógica y ABM de perfiles/módulos', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: {
        email: TEST_ENV.ADMIN_DEFAULT_EMAIL,
        password: TEST_ENV.ADMIN_DEFAULT_PASSWORD,
      },
    });
    assert.equal(adminLogin.status, 200);
    adminCookie = adminLogin.cookiePair;

    const usersRes = await httpReq('/api/users', { cookie: adminCookie });
    assert.equal(usersRes.status, 200);
    const soleAdmin = usersRes.data.users.find((u) => u.email === TEST_ENV.ADMIN_DEFAULT_EMAIL);
    assert.equal(soleAdmin.esUnicoAdmin, true);

    const profilesRes = await httpReq('/api/profiles', { cookie: adminCookie });
    const adminProfile = profilesRes.data.profiles.find((p) => p.codigo === 'admin');
    const clienteProfile = profilesRes.data.profiles.find((p) => p.codigo === 'cliente');

    // Sole admin CANNOT be modified, demoted, or soft-deleted
    const editSole = await httpReq(`/api/users/${soleAdmin.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      json: {
        nombre: 'Intento Modificar',
        email: soleAdmin.email,
        perfilId: adminProfile.id,
      },
    });
    assert.equal(editSole.status, 409);

    const demoteSole = await httpReq(`/api/users/${soleAdmin.id}/profile`, {
      method: 'PATCH',
      cookie: adminCookie,
      json: { perfilId: clienteProfile.id },
    });
    assert.equal(demoteSole.status, 409);

    const deleteSole = await httpReq(`/api/users/${soleAdmin.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(deleteSole.status, 409);

    // Creating a second admin MUST be rejected (strict single-admin policy)
    const secondAdmin = await httpReq('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        nombre: 'Admin Secundario',
        email: 'admin2@pfstudio.ar',
        password: 'Admin2Password!',
        confirmPassword: 'Admin2Password!',
        perfilId: adminProfile.id,
        emailVerificado: true,
      },
    });
    assert.equal(secondAdmin.status, 403);

    // Creating a custom profile MUST be rejected (strict two-role policy: admin + cliente)
    const modsRes = await httpReq('/api/modules', { cookie: adminCookie });
    const dashMod = modsRes.data.modules.find((m) => m.codigo === 'dashboard');
    const misPedidosMod = modsRes.data.modules.find((m) => m.codigo === 'mis_pedidos');
    const mastersMod = modsRes.data.modules.find((m) => m.codigo === 'tablas_maestras');

    const newProf = await httpReq('/api/profiles', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        codigo: 'catalogo_mgr',
        nombre: 'Gestor de Catálogo',
        descripcion: 'Solo tablas maestras',
        moduloIds: [dashMod.id, mastersMod.id],
      },
    });
    assert.equal(newProf.status, 403);

    // Granting admin modules to cliente profile MUST be rejected (403)
    const escalateClientProfile = await httpReq(`/api/profiles/${clienteProfile.id}/modules`, {
      method: 'PUT',
      cookie: adminCookie,
      json: { moduloIds: [dashMod.id, mastersMod.id] },
    });
    assert.equal(escalateClientProfile.status, 403);

    // Promoting an existing customer to admin MUST be rejected (403)
    const luciaUser = usersRes.data.users.find((u) => u.email === 'lucia@pfstudio.test');
    const promoteLucia = await httpReq(`/api/users/${luciaUser.id}/profile`, {
      method: 'PATCH',
      cookie: adminCookie,
      json: { perfilId: adminProfile.id },
    });
    assert.equal(promoteLucia.status, 403);

    // Create, soft-delete, block login, and restore a regular cliente user
    const managedClient = await httpReq('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        nombre: 'Cliente Gestionado',
        email: 'cliente.gestionado@pfstudio.test',
        password: 'Cliente2Password!',
        confirmPassword: 'Cliente2Password!',
        perfilId: clienteProfile.id,
        emailVerificado: true,
      },
    });
    assert.equal(managedClient.status, 201);

    const softDel2 = await httpReq(`/api/users/${managedClient.data.user.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(softDel2.status, 200);
    assert.equal(softDel2.data.user.activo, 0);

    // Soft-deleted user cannot log in
    const deletedLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'cliente.gestionado@pfstudio.test', password: 'Cliente2Password!' },
    });
    assert.equal(deletedLogin.status, 403);

    // Restore soft-deleted cliente user
    const restored2 = await httpReq(`/api/users/${managedClient.data.user.id}/restore`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(restored2.status, 200);
    assert.equal(restored2.data.user.activo, 1);

    // Customer still cannot access admin endpoints
    const luciaStillNoUsers = await httpReq('/api/users', { cookie: clientCookie });
    assert.equal(luciaStillNoUsers.status, 403);

    // Customers cannot receive ANY panel module (even dashboard/mis_pedidos -> 403); empty array is allowed
    const assignDashToClient = await httpReq(`/api/profiles/${clienteProfile.id}/modules`, {
      method: 'PUT',
      cookie: adminCookie,
      json: { moduloIds: [dashMod.id] },
    });
    assert.equal(assignDashToClient.status, 403);

    const assignMisPedidosToClient = await httpReq(`/api/profiles/${clienteProfile.id}/modules`, {
      method: 'PUT',
      cookie: adminCookie,
      json: { moduloIds: [misPedidosMod.id] },
    });
    assert.equal(assignMisPedidosToClient.status, 403);

    const keepEmptyClientMods = await httpReq(`/api/profiles/${clienteProfile.id}/modules`, {
      method: 'PUT',
      cookie: adminCookie,
      json: { moduloIds: [] },
    });
    assert.equal(keepEmptyClientMods.status, 200);
  });

  it('7. Tablas maestras funcionales con validación de unicidad, formatos y baja lógica', async () => {
    // Create category
    const cat = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie: adminCookie,
      json: { codigo: 'corporativo', nombre: 'Kits Corporativos', descripcion: 'Regalos empresas' },
    });
    assert.equal(cat.status, 201);

    // Duplicate code rejected
    const dupCat = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie: adminCookie,
      json: { codigo: 'corporativo', nombre: 'Otro nombre' },
    });
    assert.equal(dupCat.status, 409);

    // Create product in that category with variant stock
    const prod = await httpReq('/api/masters/products', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        codigo: 'kit_bienvenida',
        nombre: 'Kit Bienvenida Empresa',
        categoriaId: cat.data.category.id,
        precioBase: 25000,
        variantes: [{ codigo: 'box_s', label: 'Caja estándar', extraPrice: 0, stock: 12 }],
      },
    });
    assert.equal(prod.status, 201);

    // Cannot soft-delete category while it has active product
    const delCatFail = await httpReq(`/api/masters/categories/${cat.data.category.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delCatFail.status, 409);

    // Create payment method & order status with hex color format validation
    const badStatus = await httpReq('/api/masters/order-statuses', {
      method: 'POST',
      cookie: adminCookie,
      json: { codigo: 'empaque', nombre: 'En empaque', color: 'rojo', orden: 3 },
    });
    assert.equal(badStatus.status, 400);

    const okStatus = await httpReq('/api/masters/order-statuses', {
      method: 'POST',
      cookie: adminCookie,
      json: { codigo: 'empaque', nombre: 'En empaque', color: '#0EA5E9', orden: 3 },
    });
    assert.equal(okStatus.status, 201);
  });

  it('Carrito WhatsApp: registro, propiedad, reintento idempotente y stock al confirmar', async () => {
    // Re-authenticate customer session after PUT /api/profiles/:id/modules in test 6 revoked cliente sessions
    const clientLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia@pfstudio.test', password: 'NuevaClave2026#' },
    });
    assert.equal(clientLogin.status, 200);
    clientCookie = clientLogin.cookiePair;

    const product = db.prepare("SELECT p.codigo AS productCode, pv.codigo AS variantCode, pv.id, pv.stock FROM productos p JOIN producto_variantes pv ON pv.producto_id=p.id JOIN categorias c ON c.id=p.categoria_id WHERE p.activo=1 AND p.deleted_at IS NULL AND c.activo=1 AND c.deleted_at IS NULL AND pv.activo=1 AND pv.stock>=2 LIMIT 1").get();
    assert.ok(product);
    const body = { requestKey: '12345678-1234-1234-1234-123456789abc', items: [{ productCode: product.productCode, variantCode: product.variantCode, cantidad: 1 }], clienteEmail: 'falso@example.com' };
    const stock = () => db.prepare('SELECT stock FROM producto_variantes WHERE id=?').get(product.id).stock;
    const anonymous = await httpReq('/api/transactions/whatsapp', { method:'POST', json:body });
    assert.equal(anonymous.status,401);
    const result = await httpReq('/api/transactions/whatsapp', { method:'POST', cookie:clientCookie, json:body });
    assert.equal(result.status,201, JSON.stringify(result.data));
    const order = result.data.transaction;
    assert.equal(order.stockConfirmado,false);
    assert.notEqual(order.clienteEmail,'falso@example.com');
    const replay = await httpReq('/api/transactions/whatsapp', { method:'POST', cookie:clientCookie, json:body });
    assert.equal(replay.data.transaction.id,order.id);
    assert.equal(stock(),product.stock);
    const own = await httpReq('/api/transactions?scope=mine',{cookie:clientCookie});
    const all = await httpReq('/api/transactions?scope=all',{cookie:adminCookie});
    assert.ok(own.data.transactions.some(t=>t.id===order.id));
    assert.ok(all.data.transactions.some(t=>t.id===order.id));
    const denied = await httpReq('/api/transactions/'+order.id+'/confirm', {method:'POST',cookie:clientCookie,json:{}});
    assert.equal(denied.status,403);
    const confirm = await httpReq('/api/transactions/'+order.id+'/confirm', {method:'POST',cookie:adminCookie,json:{}});
    assert.equal(confirm.status,200, JSON.stringify(confirm.data));
    assert.equal(confirm.data.transaction.stockConfirmado,true);
    assert.equal(stock(),product.stock-1);
    const again = await httpReq('/api/transactions/'+order.id+'/confirm', {method:'POST',cookie:adminCookie,json:{}});
    assert.equal(again.status,200);
    assert.equal(stock(),product.stock-1);
    const cancel = await httpReq('/api/transactions/'+order.id+'/rollback', {method:'POST',cookie:adminCookie,json:{motivo:'Prueba de reversión'}});
    assert.equal(cancel.status,200);
    assert.equal(stock(),product.stock);
    const pending = await httpReq('/api/transactions/whatsapp',{method:'POST',cookie:clientCookie,json:{...body,requestKey:'12345678-1234-1234-1234-123456789abd'}});
    assert.equal(pending.status,201);
    const cancelled = await httpReq('/api/transactions/'+pending.data.transaction.id+'/rollback',{method:'POST',cookie:clientCookie,json:{motivo:'Prueba de cancelación'}});
    assert.equal(cancelled.status,200);
    assert.equal(stock(),product.stock);
    // Clean test orders and their audit logs to preserve existing suite assertions.
    db.prepare('DELETE FROM transaccion_logs WHERE pedido_id IN (?, ?)').run(order.id, pending.data.transaction.id);
    db.prepare('DELETE FROM pedidos WHERE id IN (?, ?)').run(order.id, pending.data.transaction.id);
  });

  it('8. Transacciones funcionales: commit atómico, ROLLBACK automático ante error/stock insuficiente y reversión manual con reposición de stock', async () => {
    const prodsRes = await httpReq('/api/masters/products', { cookie: adminCookie });
    const payRes = await httpReq('/api/masters/payment-methods', { cookie: adminCookie });

    const taza = prodsRes.data.products.find((p) => p.codigo === 'taza');
    const botella = prodsRes.data.products.find((p) => p.codigo === 'botella');
    const varTaza = taza.variantes[0];
    const varBotella = botella.variantes[0];
    const transferencia = payRes.data.paymentMethods.find((m) => m.codigo === 'transferencia');

    const initialTazaStock = varTaza.stock;
    const initialBotellaStock = varBotella.stock;
    const countOrdersBefore = db.prepare('SELECT COUNT(*) as c FROM pedidos').get().c;

    // A) Automatic ROLLBACK when 2nd item exceeds available stock (item 1 stock MUST stay intact!)
    const insufficientRes = await httpReq('/api/transactions', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        clienteNombre: 'Cliente Prueba Rollback',
        clienteEmail: 'rollback@test.com',
        metodoPagoId: transferencia.id,
        items: [
          { varianteId: varTaza.id, cantidad: 3 },
          { varianteId: varBotella.id, cantidad: initialBotellaStock + 50 },
        ],
      },
    });
    assert.equal(insufficientRes.status, 409);
    assert.match(insufficientRes.data.error, /ROLLBACK/i);

    // Verify ZERO partial state persisted
    const stockTazaAfterFail = db
      .prepare('SELECT stock FROM producto_variantes WHERE id = ?')
      .get(varTaza.id).stock;
    assert.equal(stockTazaAfterFail, initialTazaStock, 'El stock del ítem 1 debe permanecer intacto tras ROLLBACK');
    assert.equal(db.prepare('SELECT COUNT(*) as c FROM pedidos').get().c, countOrdersBefore);

    // B) Automatic ROLLBACK on simulated transaction failure
    const simRes = await httpReq('/api/transactions', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        clienteNombre: 'Cliente Simulación',
        clienteEmail: 'sim@test.com',
        metodoPagoId: transferencia.id,
        simularFalloRollback: true,
        items: [{ varianteId: varTaza.id, cantidad: 2 }],
      },
    });
    assert.equal(simRes.status, 409);
    assert.equal(
      db.prepare('SELECT stock FROM producto_variantes WHERE id = ?').get(varTaza.id).stock,
      initialTazaStock,
    );

    // C) Successful ACID Transaction COMMIT
    const okOrder = await httpReq('/api/transactions', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        clienteNombre: 'Facundo Cliente',
        clienteEmail: 'facundo@test.com',
        clienteTelefono: '+54 9 11 4000-5000',
        metodoPagoId: transferencia.id,
        items: [
          { varianteId: varTaza.id, cantidad: 4 },
          { varianteId: varBotella.id, cantidad: 2 },
        ],
      },
    });
    assert.equal(okOrder.status, 201);
    assert.equal(okOrder.data.transaction.revertido, false);
    assert.equal(
      db.prepare('SELECT stock FROM producto_variantes WHERE id = ?').get(varTaza.id).stock,
      initialTazaStock - 4,
    );
    assert.equal(
      db.prepare('SELECT stock FROM producto_variantes WHERE id = ?').get(varBotella.id).stock,
      initialBotellaStock - 2,
    );

    // D) Explicit Transaction ROLLBACK / Reversal restores all stock atomically
    const orderId = okOrder.data.transaction.id;
    const rbRes = await httpReq(`/api/transactions/${orderId}/rollback`, {
      method: 'POST',
      cookie: adminCookie,
      json: { motivo: 'Reversión solicitada para prueba integral' },
    });
    assert.equal(rbRes.status, 200);
    assert.equal(rbRes.data.transaction.revertido, true);
    assert.equal(rbRes.data.transaction.estadoCodigo, 'revertido');
    assert.equal(
      db.prepare('SELECT stock FROM producto_variantes WHERE id = ?').get(varTaza.id).stock,
      initialTazaStock,
    );
    assert.equal(
      db.prepare('SELECT stock FROM producto_variantes WHERE id = ?').get(varBotella.id).stock,
      initialBotellaStock,
    );

    // Second rollback attempt on same order rejected
    const rbAgain = await httpReq(`/api/transactions/${orderId}/rollback`, {
      method: 'POST',
      cookie: adminCookie,
      json: { motivo: 'Intento duplicado' },
    });
    assert.equal(rbAgain.status, 409);

    // Audit log captured COMMIT, automatic ROLLBACK, and manual REVERSION_ROLLBACK
    const logActions = db
      .prepare('SELECT DISTINCT accion FROM transaccion_logs')
      .all()
      .map((r) => r.accion);
    assert.ok(logActions.includes('CREACION_COMMIT'));
    assert.ok(logActions.includes('CREACION_ROLLBACK'));
    assert.ok(logActions.includes('REVERSION_ROLLBACK'));
  });

  it('9. Ningún archivo en src/ utiliza alerts, confirms o prompts nativos del navegador', () => {
    const srcDir = path.resolve(process.cwd(), 'src');
    const offending = [];

    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx|astro|js|mjs)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          if (/\b(?:window\.)?(?:alert|confirm|prompt)\s*\(/.test(content)) {
            offending.push(full);
          }
        }
      }
    }

    walk(srcDir);
    assert.deepEqual(offending, [], `Se encontraron dialogs nativos del navegador en: ${offending.join(', ')}`);
  });

  it('10. Protección del perfil sistema admin, admin no verificado no desprotege al admin único, HTML protegido y cierre de sesión', async () => {
    const profilesRes = await httpReq('/api/profiles', { cookie: adminCookie });
    const adminProfile = profilesRes.data.profiles.find((p) => p.codigo === 'admin');
    const clienteProfile = profilesRes.data.profiles.find((p) => p.codigo === 'cliente');

    // System admin and cliente profiles cannot be soft-deleted
    const delAdminProf = await httpReq(`/api/profiles/${adminProfile.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delAdminProf.status, 409);

    const delClientProf = await httpReq(`/api/profiles/${clienteProfile.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delClientProf.status, 409);

    // System admin profile cannot lose core modules (empty array rejected)
    const stripAdminMods = await httpReq(`/api/profiles/${adminProfile.id}/modules`, {
      method: 'PUT',
      cookie: adminCookie,
      json: { moduloIds: [] },
    });
    assert.equal(stripAdminMods.status, 409);

    // Built HTML pages served properly when authorized
    const homeHtml = await httpReq('/');
    assert.equal(homeHtml.status, 200);
    assert.match(String(homeHtml.data), /PFstudio/);

    const panelHtml = await httpReq('/panel/usuarios', { cookie: adminCookie });
    assert.equal(panelHtml.status, 200);
    assert.match(String(panelHtml.data), /ABM de Usuarios/);

    // Logout revokes session & subsequent protected page redirects to /acceso
    const logoutRes = await httpReq('/api/auth/logout', { method: 'POST', cookie: adminCookie });
    assert.equal(logoutRes.status, 200);
    const panelAfterLogout = await httpReq('/panel/usuarios', { cookie: adminCookie });
    assert.equal(panelAfterLogout.status, 302);
    assert.match(panelAfterLogout.headers.get('location') || '', /^\/acceso\?/);
  });

  it('11. Bloqueo de bypass por .html / HEAD en rutas protegidas y manejo seguro de URI malformada', async () => {
    // Unauthenticated attempts via index.html, .html, and HEAD must ALL redirect (302), never return 200
    for (const p of ['/panel/usuarios/index.html', '/panel/usuarios.html', '/panel/index.html']) {
      const res = await httpReq(p);
      assert.equal(res.status, 302, `La ruta ${p} no debe evadir el guard de sesión`);
      assert.match(res.headers.get('location') || '', /^\/acceso\?.*motivo=sesion_requerida/);
    }

    const headRes = await httpReq('/panel/usuarios', { method: 'HEAD' });
    assert.equal(headRes.status, 302);

    // Malformed percent-encoding must return 400 cleanly without crashing
    const badUri = await httpReq('/%E0%A4%A');
    assert.equal(badUri.status, 400);
  });

  it('12. Invariante de administrador único (facundoesquivel03@gmail.com) y defensa en profundidad en sesión', async () => {
    // Even if ADMIN_DEFAULT_EMAIL tries to override the sole admin, bootstrap always locks it to SOLE_ADMIN_EMAIL
    const overrideEnv = {
      ...TEST_ENV,
      ADMIN_DEFAULT_EMAIL: 'otro-admin@evil.example',
    };
    const freshDb = await createDatabase(':memory:', overrideEnv);
    const freshSrv = createProductionServer({
      db: freshDb,
      envOverrides: overrideEnv,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => freshSrv.listen(0, '127.0.0.1', resolve));
    const freshUrl = `http://127.0.0.1:${freshSrv.address().port}`;

    async function req(urlPath, { method = 'GET', json, cookie = '' } = {}) {
      const headers = {};
      if (cookie) headers.Cookie = cookie;
      let body;
      if (json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(json);
      }
      const r = await fetch(`${freshUrl}${urlPath}`, { method, headers, body, redirect: 'manual' });
      const text = await r.text();
      return {
        status: r.status,
        cookiePair: (r.headers.get('set-cookie') || '').split(';')[0],
        data: text ? JSON.parse(text) : null,
      };
    }

    try {
      // Only 2 system profiles exist: admin and cliente (no operador)
      const profileCodes = freshDb
        .prepare('SELECT codigo FROM perfiles WHERE activo = 1 ORDER BY codigo ASC')
        .all()
        .map((r) => r.codigo);
      assert.deepEqual(profileCodes, ['admin', 'cliente']);

      // Only SOLE_ADMIN_EMAIL is seeded as admin
      const fakeAdminLogin = await req('/api/auth/login', {
        method: 'POST',
        json: { email: 'otro-admin@evil.example', password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
      });
      assert.equal(fakeAdminLogin.status, 401);

      const soleLogin = await req('/api/auth/login', {
        method: 'POST',
        json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
      });
      assert.equal(soleLogin.status, 200);
      assert.equal(soleLogin.data.user.email, SOLE_ADMIN_EMAIL);
      assert.equal(soleLogin.data.user.perfil.codigo, 'admin');

      // Defense in depth: even if a rogue account is manually given perfil=admin directly in DB,
      // loginUser refuses to grant admin access
      const reg = await req('/api/auth/register', {
        method: 'POST',
        json: {
          name: 'Rogue User',
          email: 'rogue@pfstudio.test',
          password: 'RoguePassword1!',
          confirmPassword: 'RoguePassword1!',
        },
      });
      assert.equal(reg.status, 201);
      const adminProfId = freshDb.prepare("SELECT id FROM perfiles WHERE codigo = 'admin'").get().id;
      freshDb
        .prepare("UPDATE usuarios SET email_verificado = 1, perfil_id = ? WHERE email = 'rogue@pfstudio.test'")
        .run(adminProfId);

      const rogueLogin = await req('/api/auth/login', {
        method: 'POST',
        json: { email: 'rogue@pfstudio.test', password: 'RoguePassword1!' },
      });
      assert.equal(rogueLogin.status, 403);
    } finally {
      await new Promise((resolve) => freshSrv.close(resolve));
      await freshDb.close();
    }
  });

  it('13. Aislamiento total del panel (solo admin), restricción de simularFalloRollback y compras de clientes en tienda', async () => {
    // Re-login as admin
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: TEST_ENV.ADMIN_DEFAULT_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    const freshAdminCookie = adminLogin.cookiePair;

    // Create a clean cliente user (verified) directly via admin API
    const profilesRes = await httpReq('/api/profiles', { cookie: freshAdminCookie });
    const clienteProf = profilesRes.data.profiles.find((p) => p.codigo === 'cliente');

    const cUser = await httpReq('/api/users', {
      method: 'POST',
      cookie: freshAdminCookie,
      json: {
        nombre: 'Cliente Aislado',
        email: 'aislado@pfstudio.test',
        password: 'ClientePass1!',
        confirmPassword: 'ClientePass1!',
        perfilId: clienteProf.id,
        emailVerificado: true,
      },
    });
    assert.equal(cUser.status, 201);

    const cLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'aislado@pfstudio.test', password: 'ClientePass1!' },
    });
    assert.equal(cLogin.status, 200);
    assert.deepEqual(cLogin.data.user.modulos, [], 'Un cliente no debe recibir módulos del panel');
    const isolatedCookie = cLogin.cookiePair;

    // Cliente MUST be denied /api/dashboard (403) and /api/masters/* (403)
    const dashRes = await httpReq('/api/dashboard', { cookie: isolatedCookie });
    assert.equal(dashRes.status, 403);
    assert.equal((await httpReq('/api/masters/products', { cookie: isolatedCookie })).status, 403);

    // Cliente passing simularFalloRollback=true MUST be ignored (order succeeds normally using public catalog/admin ids)
    const prods = (await httpReq('/api/masters/products', { cookie: freshAdminCookie })).data.products;
    const pays = (await httpReq('/api/masters/payment-methods', { cookie: freshAdminCookie })).data.paymentMethods;
    const varId = prods[0].variantes[0].id;
    const clientOrder = await httpReq('/api/transactions/whatsapp', {
      method: 'POST',
      cookie: isolatedCookie,
      json: {
        requestKey: crypto.randomUUID(),
        clienteNombre: 'Cliente Aislado',
        clienteEmail: 'aislado@pfstudio.test',
        metodoPagoId: pays[0].id,
        simularFalloRollback: true,
        items: [{ varianteId: varId, cantidad: 1 }],
      },
    });
    assert.equal(clientOrder.status, 201);
    assert.equal(clientOrder.data.transaction.stockConfirmado, false);
    const forbiddenDirect = await httpReq('/api/transactions', { method:'POST', cookie:isolatedCookie, json:{ items:[{varianteId:varId,cantidad:1}], metodoPagoId:pays[0].id } });
    assert.equal(forbiddenDirect.status, 403);

    // Any /panel* hit by a customer redirects to storefront "/"
    const deniedRes = await httpReq('/panel/usuarios/index.html', { cookie: isolatedCookie });
    assert.equal(deniedRes.status, 302);
    assert.equal(deniedRes.headers.get('location'), '/?acceso_denegado=usuarios');
  });

  it('14. Integridad referencial en reactivación lógica (usuario con perfil inactivo y producto con categoría inactiva)', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: TEST_ENV.ADMIN_DEFAULT_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    const cookie = adminLogin.cookiePair;

    // A) Legacy inactive profile + User restore integrity (409)
    const legacyProfInsert = db
      .prepare(
        "INSERT INTO perfiles (codigo, nombre, descripcion, es_sistema, activo, deleted_at) VALUES ('legacy_prof', 'Perfil Legacy', 'Desactivado', 0, 0, datetime('now'))",
      )
      .run();
    const legacyUserInsert = db
      .prepare(
        "INSERT INTO usuarios (nombre, email, password_hash, perfil_id, email_verificado, activo, deleted_at) VALUES ('Usuario Legacy', 'legacy@pfstudio.test', 'scrypt$00$00', ?, 1, 0, datetime('now'))",
      )
      .run(legacyProfInsert.lastInsertRowid);
    const restoreUserFail = await httpReq(`/api/users/${legacyUserInsert.lastInsertRowid}/restore`, {
      method: 'POST',
      cookie,
    });
    assert.equal(restoreUserFail.status, 409);

    // B) Category + Product restore integrity
    const tempCat = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie,
      json: { codigo: 'temp_cat', nombre: 'Categoría Temporal' },
    });
    const tempProd = await httpReq('/api/masters/products', {
      method: 'POST',
      cookie,
      json: {
        codigo: 'temp_prod',
        nombre: 'Producto Temporal',
        categoriaId: tempCat.data.category.id,
        precioBase: 5000,
      },
    });
    assert.equal((await httpReq(`/api/masters/products/${tempProd.data.product.id}`, { method: 'DELETE', cookie })).status, 200);
    assert.equal((await httpReq(`/api/masters/categories/${tempCat.data.category.id}`, { method: 'DELETE', cookie })).status, 200);
    const restoreProdFail = await httpReq(`/api/masters/products/${tempProd.data.product.id}/restore`, {
      method: 'POST',
      cookie,
    });
    assert.equal(restoreProdFail.status, 409);
  });

  it('15. Envío SMTP real contra servidor mock TCP (AUTH PLAIN, AUTH LOGIN y dot-stuffing RFC 5321)', async () => {
    async function runSmtpTest(authMode) {
      let receivedData = '';
      let authSeen = '';

      const smtpServer = net.createServer((socket) => {
        let state = 'CMD';
        let buf = '';
        socket.write('220 mock.smtp.local ESMTP Ready\r\n');
        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          while (true) {
            if (state === 'DATA') {
              const endIdx = buf.indexOf('\r\n.\r\n');
              if (endIdx === -1) break;
              receivedData = buf.slice(0, endIdx);
              buf = buf.slice(endIdx + 5);
              state = 'CMD';
              socket.write('250 2.0.0 OK queued\r\n');
              continue;
            }
            const idx = buf.indexOf('\r\n');
            if (idx === -1) break;
            const line = buf.slice(0, idx);
            buf = buf.slice(idx + 2);

            if (state === 'LOGIN_USER') {
              state = 'LOGIN_PASS';
              socket.write('334 UGFzc3dvcmQ6\r\n');
            } else if (state === 'LOGIN_PASS') {
              authSeen = 'LOGIN';
              state = 'CMD';
              socket.write('235 Authentication successful\r\n');
            } else if (line.startsWith('EHLO')) {
              if (authMode === 'LOGIN') {
                socket.write('250-mock.smtp.local\r\n250 AUTH LOGIN\r\n');
              } else {
                socket.write('250-mock.smtp.local\r\n250 AUTH PLAIN LOGIN\r\n');
              }
            } else if (line.startsWith('AUTH PLAIN')) {
              authSeen = 'PLAIN';
              socket.write('235 Authentication successful\r\n');
            } else if (line === 'AUTH LOGIN') {
              state = 'LOGIN_USER';
              socket.write('334 VXNlcm5hbWU6\r\n');
            } else if (line.startsWith('MAIL FROM:') || line.startsWith('RCPT TO:')) {
              socket.write('250 OK\r\n');
            } else if (line === 'DATA') {
              state = 'DATA';
              socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
            } else if (line === 'QUIT') {
              socket.write('221 Bye\r\n');
              socket.end();
            } else {
              socket.write('500 Unrecognized command\r\n');
            }
          }
        });
      });

      await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
      const port = smtpServer.address().port;

      try {
        // Default requireTls=true MUST refuse plaintext AUTH when server omits STARTTLS
        const blockedTls = await dispatchEmail(
          db,
          {
            isProduction: false,
            allowDevEmailPreview: false,
            smtp: {
              host: '127.0.0.1',
              port,
              secure: false,
              requireTls: true,
              user: 'mailer@pfstudio.ar',
              pass: 'smtp-secret-123',
              from: 'PFstudio <no-reply@pfstudio.ar>',
            },
          },
          {
            to: 'destino@pfstudio.test',
            subject: 'Prueba STARTTLS obligatorio',
            text: 'No debe enviarse en texto plano',
            html: '<p>No enviar</p>',
            actionUrl: 'http://localhost:4321/verificar-email?token=secreto-no-filtrar',
            tipo: 'verificacion',
          },
        );
        assert.equal(blockedTls.estado, 'error');
        assert.equal(blockedTls.previewUrl, null, 'Nunca debe devolver previewUrl en error SMTP');

        // Explicit requireTls=false succeeds against mock plaintext TCP server
        const res = await dispatchEmail(
          db,
          {
            isProduction: false,
            allowDevEmailPreview: false,
            smtp: {
              host: '127.0.0.1',
              port,
              secure: false,
              requireTls: false,
              user: 'mailer@pfstudio.ar',
              pass: 'smtp-secret-123',
              from: 'PFstudio <no-reply@pfstudio.ar>',
            },
          },
          {
            to: 'destino@pfstudio.test',
            subject: 'Prueba SMTP real',
            text: 'Linea normal\n.Linea con punto inicial\nFin',
            html: '<p>Hola</p>\n.punto',
            actionUrl: 'http://localhost:4321/verificar-email?token=abc',
            tipo: 'verificacion',
          },
        );
        assert.equal(res.estado, 'enviado_smtp');
        assert.equal(res.errorDetalle, null);
        assert.equal(res.previewUrl, null);
        assert.equal(authSeen, authMode);
        assert.ok(receivedData.includes('\r\n..Linea con punto inicial\r\n'), 'Debe aplicar dot-stuffing RFC 5321');
      } finally {
        await new Promise((resolve) => smtpServer.close(resolve));
      }
    }

    await runSmtpTest('PLAIN');
    await runSmtpTest('LOGIN');
  });

  it('16. Verificación de correo mediante código OTP de 6 dígitos (rechaza incorrecto, acepta válido e invalida reutilización)', async () => {
    const reg = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Lucia OTP',
        email: 'lucia.otp@pfstudio.test',
        password: 'OtpUser123!',
        confirmPassword: 'OtpUser123!',
      },
    });
    assert.equal(reg.status, 201);
    const code = reg.data.emailDelivery?.previewCode;
    assert.match(String(code), /^\d{6}$/, 'Debe generar un código OTP numérico de 6 dígitos');

    // Wrong 6-digit code must fail
    const wrongCode = code === '000000' ? '111111' : '000000';
    const badRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'lucia.otp@pfstudio.test', code: wrongCode },
    });
    assert.equal(badRes.status, 400);

    // Valid 6-digit code verifies the account
    const okRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'lucia.otp@pfstudio.test', code },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data.verified, true);

    // Reusing the same OTP must fail
    const reuseRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'lucia.otp@pfstudio.test', code },
    });
    assert.equal(reuseRes.status, 400);

    // Login now succeeds
    const loginRes = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'lucia.otp@pfstudio.test', password: 'OtpUser123!' },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.email, 'lucia.otp@pfstudio.test');
  });

  it('17. Traductor SQL para PostgreSQL convierte placeholders, datetime, INSERT OR IGNORE y RETURNING id', () => {
    const q1 = translateSqlForPg(
      "UPDATE usuarios SET nombre = ?, updated_at = datetime('now') WHERE email = ? AND nota != 'hola?'",
    );
    assert.equal(
      q1,
      "UPDATE usuarios SET nombre = $1, updated_at = NOW() WHERE email = $2 AND nota != 'hola?'",
    );

    const q2 = translateSqlForPg(
      'INSERT OR IGNORE INTO modulos (codigo, nombre) VALUES (?, ?)',
      { returningId: true },
    );
    assert.equal(
      q2,
      'INSERT INTO modulos (codigo, nombre) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    );

    const q3 = translateSqlForPg(
      'INSERT INTO usuarios (nombre, email) VALUES (?, ?)',
      { returningId: true },
    );
    assert.equal(
      q3,
      'INSERT INTO usuarios (nombre, email) VALUES ($1, $2) RETURNING id',
    );

    const q4 = translateSqlForPg(
      'INSERT INTO perfil_modulos (perfil_id, modulo_id) VALUES (?, ?)',
      { returningId: true },
    );
    assert.equal(
      q4,
      'INSERT INTO perfil_modulos (perfil_id, modulo_id) VALUES ($1, $2)',
    );
  });

  it('18. Configuración fail-closed en producción (rechaza SESSION_SECRET débil y contraseña default del admin)', () => {
    assert.throws(
      () =>
        getEnvConfig({
          NODE_ENV: 'production',
          SESSION_SECRET: 'short',
          ADMIN_DEFAULT_PASSWORD: 'StrongProdPassword2026!',
        }),
      /SESSION_SECRET/i,
    );
    assert.throws(
      () =>
        getEnvConfig({
          NODE_ENV: 'production',
          SESSION_SECRET: 'a_very_strong_random_production_secret_with_at_least_32_chars',
          ADMIN_DEFAULT_PASSWORD: 'Admin123!',
        }),
      /ADMIN_DEFAULT_PASSWORD/i,
    );
    const okProd = getEnvConfig({
      NODE_ENV: 'production',
      APP_URL: 'https://pfstudio.ar',
      SESSION_SECRET: 'a_very_strong_random_production_secret_with_at_least_32_chars',
      ADMIN_DEFAULT_PASSWORD: 'StrongProdPassword2026!',
      ALLOW_DEV_EMAIL_PREVIEW: 'true',
      DISABLE_RATE_LIMIT: 'true',
    });
    assert.equal(okProd.isProduction, true);
    assert.equal(okProd.adminSeed.email, SOLE_ADMIN_EMAIL);
    assert.equal(okProd.allowDevEmailPreview, false, 'ALLOW_DEV_EMAIL_PREVIEW nunca debe activarse en producción');
    assert.equal(okProd.disableRateLimit, false, 'DISABLE_RATE_LIMIT nunca debe activarse en producción');
  });

  it('19. Sin ALLOW_DEV_EMAIL_PREVIEW no filtra tokens/OTP en respuestas, redacta email_outbox y oculta engine en /api/health', async () => {
    const strictEnv = {
      APP_URL: 'http://localhost:4321',
      SESSION_SECRET: 'strict_secret_key_for_pfstudio_security_tests_1234567890',
      ADMIN_DEFAULT_PASSWORD: 'AdminStrictPassword1!',
      DISABLE_RATE_LIMIT: 'true',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
    };
    const strictDb = await createDatabase(':memory:', strictEnv);
    const strictSrv = createProductionServer({
      db: strictDb,
      envOverrides: strictEnv,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => strictSrv.listen(0, '127.0.0.1', resolve));
    const strictUrl = `http://127.0.0.1:${strictSrv.address().port}`;

    try {
      const healthRes = await fetch(`${strictUrl}/api/health`);
      const healthData = await healthRes.json();
      assert.equal(healthRes.status, 200);
      assert.equal(healthData.ok, true);
      assert.equal('engine' in healthData, false, '/api/health no debe exponer el motor de BD');

      const regRes = await fetch(`${strictUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Usuario Estricto',
          email: 'estricto@pfstudio.test',
          password: 'StrictUser123!',
          confirmPassword: 'StrictUser123!',
        }),
      });
      const regData = await regRes.json();
      assert.equal(regRes.status, 201);
      assert.equal(regData.emailDelivery.previewUrl, null);
      assert.equal(regData.emailDelivery.previewCode, null);

      // Outbox rows for verificacion must have redacted content and null enlace_accion
      const outboxRows = strictDb.prepare('SELECT asunto, cuerpo_texto, cuerpo_html, enlace_accion FROM email_outbox').all();
      assert.ok(outboxRows.length >= 1);
      for (const row of outboxRows) {
        assert.equal(row.enlace_accion, null);
        assert.doesNotMatch(String(row.asunto), /\d{6}/);
        assert.doesNotMatch(String(row.cuerpo_texto), /token=/i);
        assert.doesNotMatch(String(row.cuerpo_html), /token=/i);
      }

      // Forgot-password must return uniform response for existing and non-existing accounts
      const fpMissing = await fetch(`${strictUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'noexiste@pfstudio.test' }),
      });
      const fpExisting = await fetch(`${strictUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'estricto@pfstudio.test' }),
      });
      assert.deepEqual(await fpMissing.json(), await fpExisting.json());

      // Admin dashboard recentEmails must not expose enlace_accion or error_detalle
      const admLogin = await fetch(`${strictUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: SOLE_ADMIN_EMAIL, password: strictEnv.ADMIN_DEFAULT_PASSWORD }),
      });
      const admCookie = (admLogin.headers.get('set-cookie') || '').split(';')[0];
      const dashRes = await fetch(`${strictUrl}/api/dashboard`, { headers: { Cookie: admCookie } });
      const dashData = await dashRes.json();
      assert.equal(dashRes.status, 200);
      for (const em of dashData.recentEmails) {
        assert.equal('enlace_accion' in em, false);
        assert.equal('error_detalle' in em, false);
      }
    } finally {
      await new Promise((resolve) => strictSrv.close(resolve));
      await strictDb.close();
    }
  });

  it('20. Bloqueo de fuerza bruta en OTP de 6 dígitos (lockout tras 5 intentos) y rechazo de prefijo otp: en token', async () => {
    const reg = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Usuario Lockout',
        email: 'lockout.otp@pfstudio.test',
        password: 'LockoutUser1!',
        confirmPassword: 'LockoutUser1!',
      },
    });
    assert.equal(reg.status, 201);
    const validCode = reg.data.emailDelivery.previewCode;
    const wrongCode = validCode === '123456' ? '654321' : '123456';

    // Token endpoint must reject otp: prefix
    const otpPrefixAttempt = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { token: `otp:${validCode}` },
    });
    assert.equal(otpPrefixAttempt.status, 400);

    // 4 wrong OTP attempts -> 400
    for (let i = 0; i < 4; i++) {
      const r = await httpReq('/api/auth/verify-email', {
        method: 'POST',
        json: { email: 'lockout.otp@pfstudio.test', code: wrongCode },
      });
      assert.equal(r.status, 400);
    }

    // 5th wrong OTP attempt -> 429 and invalidates all active tokens
    const fifth = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'lockout.otp@pfstudio.test', code: wrongCode },
    });
    assert.equal(fifth.status, 429);

    // Now even the previously valid OTP must fail
    const afterLockout = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'lockout.otp@pfstudio.test', code: validCode },
    });
    assert.equal(afterLockout.status, 400);
  });

  it('21. Protección CSRF (Origin/Sec-Fetch-Site/Content-Type), cabeceras de seguridad y manejo seguro de Host/URL malformada', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    const cookie = adminLogin.cookiePair;

    // Security headers on HTML and API responses
    const homeRes = await httpReq('/');
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(homeRes.headers.get('referrer-policy'), 'no-referrer');
    assert.match(homeRes.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);

    // CSRF: text/plain JSON body rejected with 415
    const plainCsrf = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie,
      headers: { 'Content-Type': 'text/plain' },
      rawBody: JSON.stringify({ codigo: 'csrf_cat', nombre: 'CSRF' }),
    });
    assert.equal(plainCsrf.status, 415);

    // CSRF: mismatched Origin rejected with 403
    const badOrigin = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie,
      headers: { Origin: 'https://evil.example' },
      json: { codigo: 'csrf_cat2', nombre: 'CSRF' },
    });
    assert.equal(badOrigin.status, 403);

    // CSRF: Sec-Fetch-Site: cross-site rejected with 403
    const crossSite = await httpReq('/api/masters/categories', {
      method: 'POST',
      cookie,
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      json: { codigo: 'csrf_cat3', nombre: 'CSRF' },
    });
    assert.equal(crossSite.status, 403);

    // Raw socket test for malformed Host and protocol-relative URL (must return 400 cleanly, never crash)
    const port = server.address().port;
    const rawResp = await new Promise((resolve, reject) => {
      const sock = net.connect(port, '127.0.0.1', () => {
        sock.write('GET //a:99999/ HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
      });
      let out = '';
      sock.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      sock.on('end', () => resolve(out));
      sock.on('error', reject);
    });
    assert.match(rawResp, /^HTTP\/1\.1 400 /);
  });

  it('22. Bloqueo de bypasses en /panel* (percent-encoding, dot-segments, mayúsculas y método POST)', async () => {
    for (const bypassPath of [
      '/%70anel/usuarios',
      '/.%2fpanel/usuarios',
      '/%2fpanel/usuarios',
      '/PANEL/usuarios',
    ]) {
      const res = await httpReq(bypassPath);
      assert.equal(res.status, 302, `La ruta ${bypassPath} no debe evadir el guard de /panel`);
    }

    const postPanel = await httpReq('/panel/usuarios', { method: 'POST' });
    assert.equal(postPanel.status, 405);
  });

  it('23. Endurecimiento comercial: límites de ítems/cantidades, URL de imagen segura, filtro activo en maestros, anti-IDOR y rollback concurrente', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    const admCookie = adminLogin.cookiePair;

    // Unsafe image URL rejected (400)
    const cats = (await httpReq('/api/masters/categories', { cookie: admCookie })).data.categories;
    const badImg = await httpReq('/api/masters/products', {
      method: 'POST',
      cookie: admCookie,
      json: {
        codigo: 'xss_prod',
        nombre: 'Producto Malicioso',
        categoriaId: cats[0].id,
        precioBase: 1000,
        imagen: 'javascript:alert(1)',
      },
    });
    assert.equal(badImg.status, 400);

    // Create two distinct customer accounts
    const profiles = (await httpReq('/api/profiles', { cookie: admCookie })).data.profiles;
    const clientProf = profiles.find((p) => p.codigo === 'cliente');
    for (const [nombre, email] of [
      ['Cliente Uno', 'cliente.uno@pfstudio.test'],
      ['Cliente Dos', 'cliente.dos@pfstudio.test'],
    ]) {
      const r = await httpReq('/api/users', {
        method: 'POST',
        cookie: admCookie,
        json: {
          nombre,
          email,
          password: 'UserSecure1!',
          confirmPassword: 'UserSecure1!',
          perfilId: clientProf.id,
          emailVerificado: true,
        },
      });
      assert.equal(r.status, 201);
    }

    const c1Cookie = (
      await httpReq('/api/auth/login', {
        method: 'POST',
        json: { email: 'cliente.uno@pfstudio.test', password: 'UserSecure1!' },
      })
    ).cookiePair;
    const c2Cookie = (
      await httpReq('/api/auth/login', {
        method: 'POST',
        json: { email: 'cliente.dos@pfstudio.test', password: 'UserSecure1!' },
      })
    ).cookiePair;

    const prods = (await httpReq('/api/masters/products', { cookie: admCookie })).data.products;
    const pays = (await httpReq('/api/masters/payment-methods', { cookie: admCookie })).data.paymentMethods;
    const targetVar = prods[0].variantes[0];
    const stockBefore = db
      .prepare('SELECT stock FROM producto_variantes WHERE id = ?')
      .get(targetVar.id).stock;

    // Duplicate items summing > 999 rejected (400)
    const overQty = await httpReq('/api/transactions/whatsapp', {
      method: 'POST',
      cookie: c1Cookie,
      json: {
        requestKey: '7a3b5d00-0000-4000-8000-000000000001',
        clienteNombre: 'Cliente Uno',
        clienteEmail: 'cliente.uno@pfstudio.test',
        metodoPagoId: pays[0].id,
        items: [
          { varianteId: targetVar.id, cantidad: 600 },
          { varianteId: targetVar.id, cantidad: 500 },
        ],
      },
    });
    assert.equal(overQty.status, 400);

    // More than 50 line items rejected (400)
    const tooManyItems = await httpReq('/api/transactions/whatsapp', {
      method: 'POST',
      cookie: c1Cookie,
      json: {
        requestKey: '7a3b5d00-0000-4000-8000-000000000002',
        clienteNombre: 'Cliente Uno',
        clienteEmail: 'cliente.uno@pfstudio.test',
        metodoPagoId: pays[0].id,
        items: Array.from({ length: 51 }, () => ({ varianteId: targetVar.id, cantidad: 1 })),
      },
    });
    assert.equal(tooManyItems.status, 400);

    // Create valid order for Cliente Uno
    const orderRes = await httpReq('/api/transactions/whatsapp', {
      method: 'POST',
      cookie: c1Cookie,
      json: {
        requestKey: '7a3b5d00-0000-4000-8000-000000000003',
        clienteNombre: 'Cliente Uno',
        clienteEmail: 'cliente.uno@pfstudio.test',
        metodoPagoId: pays[0].id,
        items: [{ varianteId: targetVar.id, cantidad: 2 }],
      },
    });
    assert.equal(orderRes.status, 201);
    const orderId = orderRes.data.transaction.id;

    // Anti-IDOR / anti-oracle: Cliente Dos trying to rollback Cliente Uno's order gets uniform 404
    const crossRb = await httpReq(`/api/transactions/${orderId}/rollback`, {
      method: 'POST',
      cookie: c2Cookie,
      json: { motivo: 'Intento ajeno' },
    });
    assert.equal(crossRb.status, 404);

    // Concurrent double-rollback by Cliente Uno: ONLY ONE succeeds, stock is never double-restored
    const [rb1, rb2] = await Promise.all([
      httpReq(`/api/transactions/${orderId}/rollback`, {
        method: 'POST',
        cookie: c1Cookie,
        json: { motivo: 'Cancelación 1' },
      }),
      httpReq(`/api/transactions/${orderId}/rollback`, {
        method: 'POST',
        cookie: c1Cookie,
        json: { motivo: 'Cancelación 2' },
      }),
    ]);
    const statuses = [rb1.status, rb2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
    const stockAfter = db
      .prepare('SELECT stock FROM producto_variantes WHERE id = ?')
      .get(targetVar.id).stock;
    assert.equal(stockAfter, stockBefore, 'El stock debe restaurarse exactamente una vez');
  });

  it('24. Rate limiter por ventana deslizante bloquea intentos repetidos de login con HTTP 429 y Retry-After', async () => {
    const rlEnv = {
      APP_URL: 'http://localhost:4321',
      SESSION_SECRET: 'rate_limit_secret_key_for_pfstudio_verification_1234567890',
      ADMIN_DEFAULT_PASSWORD: 'AdminRateLimit1!',
      DISABLE_RATE_LIMIT: 'false',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
    };
    const rlDb = await createDatabase(':memory:', rlEnv);
    const rlSrv = createProductionServer({
      db: rlDb,
      envOverrides: rlEnv,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => rlSrv.listen(0, '127.0.0.1', resolve));
    const rlUrl = `http://127.0.0.1:${rlSrv.address().port}`;

    try {
      let lastStatus = 0;
      let retryAfter = '';
      for (let i = 0; i < 12; i++) {
        const res = await fetch(`${rlUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: SOLE_ADMIN_EMAIL, password: 'WrongPassword1!' }),
        });
        lastStatus = res.status;
        if (lastStatus === 429) {
          retryAfter = res.headers.get('retry-after') || '';
          break;
        }
      }
      assert.equal(lastStatus, 429, 'Debe responder 429 al superar el límite de intentos de login');
      assert.ok(Number(retryAfter) > 0, 'Debe incluir cabecera Retry-After positiva');
    } finally {
      await new Promise((resolve) => rlSrv.close(resolve));
      await rlDb.close();
    }
  });

  it('25. Bloquea bypass de /panel* con backslash (%5C), caracteres de control, dotfiles, URLs gigantes y exige no-store en HTML del panel', async () => {
    for (const maliciousPath of [
      '/panel%5Cusuarios',
      '/panel%5Cusuarios%5Cindex.html',
      '/%5Cpanel%5Cindex.html',
      '/panel%0a/usuarios',
    ]) {
      const res = await httpReq(maliciousPath);
      assert.equal(res.status, 400, `La ruta maliciosa ${maliciousPath} debe rechazarse con 400`);
    }

    // Oversized URL rejected with 414
    const longUrlRes = await httpReq(`/${'a'.repeat(2100)}`);
    assert.equal(longUrlRes.status, 414);

    // Dotfile probing returns 404
    const dotfileRes = await httpReq('/.env');
    assert.equal(dotfileRes.status, 404);

    // Authenticated /panel HTML must carry Cache-Control: no-store, private (anti web-cache-deception)
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    const injectedSearch = await httpReq('/api/users?search=' + encodeURIComponent("' OR 1=1 --"), {cookie: adminLogin.cookiePair});
    assert.equal(injectedSearch.status, 200);
    assert.deepEqual(injectedSearch.data.users, []);
    const prototypeInput = await httpReq('/api/auth/login', {method:'POST',headers:{'Content-Type':'application/json'},rawBody:'{"__proto__":{"admin":true}}'});
    assert.equal(prototypeInput.status, 400);
    const panelHtml = await httpReq('/panel/usuarios', { cookie: adminLogin.cookiePair });
    assert.equal(panelHtml.status, 200);
    assert.match(panelHtml.headers.get('cache-control') || '', /no-store/i);
    assert.match(panelHtml.headers.get('cache-control') || '', /private/i);
    assert.equal(panelHtml.headers.get('etag'), null, 'Las páginas privadas no publican validadores de caché');
    assert.equal((await httpReq('/panel/usuarios', { cookie: adminLogin.cookiePair, headers: { 'If-None-Match': '*' } })).status, 200);
    assert.equal(panelHtml.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(panelHtml.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.match(panelHtml.headers.get('content-security-policy') || '', /object-src 'none'/);
  });

  it('Recursos públicos: validadores HTTP, 304 sin cuerpo y HEAD', async () => {
    const asset = await httpReq('/favicon.svg');
    assert.equal(asset.status, 200);
    const etag = asset.headers.get('etag');
    const lastModified = asset.headers.get('last-modified');
    assert.ok(etag && lastModified);
    assert.ok(Number(asset.headers.get('content-length')) > 0);
    const cached = await httpReq('/favicon.svg', { headers: { 'If-None-Match': etag } });
    assert.equal(cached.status, 304);
    assert.equal(cached.data, null);
    assert.equal(cached.headers.get('etag'), etag);
    const since = await httpReq('/favicon.svg', { headers: { 'If-Modified-Since': lastModified } });
    assert.equal(since.status, 304);
    const stale = await httpReq('/favicon.svg', { headers: { 'If-None-Match': '"other-version"', 'If-Modified-Since': lastModified } });
    assert.equal(stale.status, 200, 'If-None-Match tiene precedencia');
    const head = await httpReq('/favicon.svg', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.data, null);
    assert.equal(head.headers.get('content-length'), asset.headers.get('content-length'));
  });

  it('26. Restablecer contraseña invalida tokens y OTPs de verificación pendientes (evita secuestro de sesión post-reset)', async () => {
    const reg = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Post Reset Guard',
        email: 'postreset@pfstudio.test',
        password: 'InitialPassword1!',
        confirmPassword: 'InitialPassword1!',
      },
    });
    assert.equal(reg.status, 201);
    const oldVerifyToken = extractTokenFromUrl(reg.data.emailDelivery.previewUrl);
    const oldOtpCode = reg.data.emailDelivery.previewCode;

    // User resets password BEFORE verifying email
    const forgot = await httpReq('/api/auth/forgot-password', {
      method: 'POST',
      json: { email: 'postreset@pfstudio.test' },
    });
    assert.equal(forgot.status, 200);
    const resetToken = extractTokenFromUrl(forgot.data.emailDelivery.previewUrl);

    const doReset = await httpReq('/api/auth/reset-password', {
      method: 'POST',
      json: {
        token: resetToken,
        password: 'NewStrongPassword2@',
        confirmPassword: 'NewStrongPassword2@',
      },
    });
    assert.equal(doReset.status, 200);

    // Old verification link and old OTP MUST both be rejected and MUST NOT mint a session cookie
    const replayLink = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { token: oldVerifyToken },
    });
    assert.equal(replayLink.status, 400);
    assert.equal(replayLink.setCookie, '');

    const replayOtp = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email: 'postreset@pfstudio.test', code: oldOtpCode },
    });
    assert.equal(replayOtp.status, 400);
    assert.equal(replayOtp.setCookie, '');
  });

  it('27. X-Forwarded-For spoofing no evade el rate limiter con TRUST_PROXY=true y límite por cuenta frena fuerza bruta distribuida', async () => {
    const proxyEnv = {
      APP_URL: 'http://localhost:4321',
      SESSION_SECRET: 'proxy_rate_limit_secret_key_for_pfstudio_verification_123456',
      ADMIN_DEFAULT_PASSWORD: 'AdminProxyLimit1!',
      TRUST_PROXY: 'true',
      TRUST_PROXY_HOPS: '1',
      DISABLE_RATE_LIMIT: 'false',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
    };
    const pDb = await createDatabase(':memory:', proxyEnv);
    const pSrv = createProductionServer({
      db: pDb,
      envOverrides: proxyEnv,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => pSrv.listen(0, '127.0.0.1', resolve));
    const pUrl = `http://127.0.0.1:${pSrv.address().port}`;

    try {
      // Attacker rotates leftmost spoofed IP while proxy appends real IP 203.0.113.50 on the right
      let spoofBlockedStatus = 0;
      for (let i = 0; i < 12; i++) {
        const res = await fetch(`${pUrl}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `198.51.100.${i + 1}, 203.0.113.50`,
          },
          body: JSON.stringify({ email: `victim${i}@pfstudio.test`, password: 'WrongPassword1!' }),
        });
        spoofBlockedStatus = res.status;
        if (spoofBlockedStatus === 429) break;
      }
      assert.equal(
        spoofBlockedStatus,
        429,
        'Rotar la IP izquierda de X-Forwarded-For no debe evadir el rate limiter',
      );

      // Distributed botnet (genuinely different rightmost IPs) hammering the sole admin email -> blocked by per-account limiter
      let acctBlockedStatus = 0;
      for (let i = 0; i < 25; i++) {
        const res = await fetch(`${pUrl}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': `198.51.100.${i + 10}`,
          },
          body: JSON.stringify({ email: SOLE_ADMIN_EMAIL, password: 'WrongPassword1!' }),
        });
        acctBlockedStatus = res.status;
        if (acctBlockedStatus === 429) break;
      }
      assert.equal(
        acctBlockedStatus,
        429,
        'El límite por cuenta debe bloquear ataques distribuidos desde múltiples IPs',
      );
    } finally {
      await new Promise((resolve) => pSrv.close(resolve));
      await pDb.close();
    }
  });

  it('28. Producción HTTPS endurecida: HSTS, CSP upgrade-insecure-requests, CSRF fail-closed sin Origin y bloqueo de downgrade HTTP y CORS OPTIONS', async () => {
    const prodEnv = {
      NODE_ENV: 'production',
      APP_URL: 'https://pfstudio.ar',
      SESSION_SECRET: 'production_https_super_secret_key_for_pfstudio_audit_1234567890',
      ADMIN_DEFAULT_PASSWORD: 'ProdStrongAdminPassword2026!',
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASS: '',
    };
    const prodDb = await createDatabase(':memory:', prodEnv);
    const prodSrv = createProductionServer({
      db: prodDb,
      envOverrides: prodEnv,
      distDir: path.resolve(process.cwd(), 'dist'),
    });
    await new Promise((resolve) => prodSrv.listen(0, '127.0.0.1', resolve));
    const prodUrl = `http://127.0.0.1:${prodSrv.address().port}`;

    try {
      // HSTS + CSP upgrade-insecure-requests on HTTPS production config
      const health = await fetch(`${prodUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.match(health.headers.get('strict-transport-security') || '', /max-age=31536000/);
      assert.match(health.headers.get('content-security-policy') || '', /upgrade-insecure-requests/);

      // OPTIONS preflight returns 204 without Access-Control-Allow-Origin
      const opt = await fetch(`${prodUrl}/api/auth/login`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(opt.status, 204);
      assert.equal(opt.headers.get('access-control-allow-origin'), null);

      // Login with valid HTTPS Origin succeeds
      const login = await fetch(`${prodUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pfstudio.ar',
        },
        body: JSON.stringify({
          email: SOLE_ADMIN_EMAIL,
          password: prodEnv.ADMIN_DEFAULT_PASSWORD,
        }),
      });
      assert.equal(login.status, 200);
      const setCookie = login.headers.get('set-cookie') || '';
      assert.ok(setCookie.includes('Secure'), 'La cookie en producción HTTPS debe llevar atributo Secure');
      const cookiePair = setCookie.split(';')[0];

      // HTTP downgrade Origin MUST be rejected (403)
      const downgradeOrigin = await fetch(`${prodUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: cookiePair,
          Origin: 'http://pfstudio.ar',
        },
      });
      assert.equal(downgradeOrigin.status, 403);

      // Cookie-authenticated empty-body POST without Origin/Referer/Sec-Fetch-Site/X-Requested-With MUST fail closed (403)
      const nakedCookiePost = await fetch(`${prodUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { Cookie: cookiePair },
      });
      assert.equal(nakedCookiePost.status, 403);

      // Same request with X-Requested-With: XMLHttpRequest succeeds (200)
      const safeLogout = await fetch(`${prodUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: cookiePair,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      assert.equal(safeLogout.status, 200);
    } finally {
      await new Promise((resolve) => prodSrv.close(resolve));
      await prodDb.close();
    }
  });

  it('29. Listado batch de transacciones incluye ítems sin N+1 y rutas eliminadas de auditoría responden 404', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    const cookie = adminLogin.cookiePair;

    const removedAuditApi = await httpReq('/api/audit/users', { cookie });
    assert.equal(removedAuditApi.status, 404);

    const txRes = await httpReq('/api/transactions?scope=all', { cookie });
    assert.equal(txRes.status, 200);
    assert.ok(txRes.data.transactions.length >= 1);
    for (const tx of txRes.data.transactions) {
      assert.ok(Array.isArray(tx.items) && tx.items.length >= 1, 'Cada pedido batch debe incluir sus ítems');
    }
  });

  it('30. /mi-perfil y /mis-pedidos requieren sesión y PATCH /api/auth/me actualiza perfil y clave de forma segura', async () => {
    // 1. Unauthenticated visits to /mi-perfil and /mis-pedidos redirect to /acceso
    for (const route of ['/mi-perfil', '/mis-pedidos']) {
      const res = await httpReq(route);
      assert.equal(res.status, 302, `${route} sin sesión debe redirigir`);
      assert.match(res.headers.get('location') || '', /\/acceso\?next=/);
    }

    // 2. Register and verify a customer account with two concurrent sessions
    const email = 'perfil-cliente@pfstudio.test';
    const initialPass = 'ClientePass2026!';
    const reg = await httpReq('/api/auth/register', {
      method: 'POST',
      json: {
        name: 'Santiago Original',
        email,
        whatsapp: '+54 9 11 5000-1111',
        password: initialPass,
        confirmPassword: initialPass,
      },
    });
    assert.equal(reg.status, 201);
    const verifyRes = await httpReq('/api/auth/verify-email', {
      method: 'POST',
      json: { email, code: reg.data.emailDelivery.previewCode },
    });
    assert.equal(verifyRes.status, 200);
    const sessionOne = verifyRes.cookiePair;

    const loginTwo = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email, password: initialPass },
    });
    assert.equal(loginTwo.status, 200);
    const sessionTwo = loginTwo.cookiePair;

    // 3. Authenticated customer is allowed past server-side guard on /mi-perfil and /mis-pedidos (never /panel)
    const panelAttempt = await httpReq('/panel', { cookie: sessionOne });
    assert.equal(panelAttempt.status, 302);
    assert.match(panelAttempt.headers.get('location') || '', /acceso_denegado/);

    const myOrdersApi = await httpReq('/api/transactions?scope=mine', { cookie: sessionOne });
    assert.equal(myOrdersApi.status, 200);
    assert.ok(Array.isArray(myOrdersApi.data.transactions));

    // 4. PATCH /api/auth/me updates name & whatsapp and ignores mass-assignment attempts (email, perfilId)
    const patchInfo = await httpReq('/api/auth/me', {
      method: 'PATCH',
      cookie: sessionOne,
      json: {
        name: 'Santiago Actualizado',
        whatsapp: '+54 9 11 6000-2222',
        email: SOLE_ADMIN_EMAIL,
        perfilId: 1,
        perfilCodigo: 'admin',
      },
    });
    assert.equal(patchInfo.status, 200);
    assert.equal(patchInfo.data.user.nombre, 'Santiago Actualizado');
    assert.equal(patchInfo.data.user.whatsapp, '+54 9 11 6000-2222');
    assert.equal(patchInfo.data.user.email, email, 'No debe permitir cambiar el email');
    assert.equal(patchInfo.data.user.perfil.codigo, 'cliente', 'No debe permitir escalar privilegios');

    // 5. Wrong current password is rejected
    const badPass = await httpReq('/api/auth/me', {
      method: 'PATCH',
      cookie: sessionOne,
      json: {
        name: 'Santiago Actualizado',
        currentPassword: 'WrongPassword1!',
        newPassword: 'NuevaClave2026!',
        confirmPassword: 'NuevaClave2026!',
      },
    });
    assert.equal(badPass.status, 400);

    // 6. Valid password change keeps current session alive and revokes other sessions
    const goodPass = await httpReq('/api/auth/me', {
      method: 'PATCH',
      cookie: sessionOne,
      json: {
        name: 'Santiago Actualizado',
        whatsapp: '+54 9 11 6000-2222',
        currentPassword: initialPass,
        newPassword: 'NuevaClave2026!',
        confirmPassword: 'NuevaClave2026!',
      },
    });
    assert.equal(goodPass.status, 200);
    assert.equal(goodPass.data.passwordChanged, true);

    const meOne = await httpReq('/api/auth/me', { cookie: sessionOne });
    assert.equal(meOne.data.authenticated, true, 'La sesión actual debe seguir activa');

    const meTwo = await httpReq('/api/auth/me', { cookie: sessionTwo });
    assert.equal(meTwo.data.authenticated, false, 'Las otras sesiones deben revocarse al cambiar clave');
  });

  it('31. Admin configura descuento porcentual por producto, /api/catalog lo refleja y el pedido cobra el precio promocional', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: SOLE_ADMIN_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.cookiePair;

    const listRes = await httpReq('/api/masters/products', { cookie: adminCookie });
    assert.equal(listRes.status, 200);
    const taza = listRes.data.products.find((p) => p.codigo === 'taza');
    assert.ok(taza, 'Debe existir el producto semilla taza');

    // Out-of-range discounts rejected with 400
    const badDisc = await httpReq(`/api/masters/products/${taza.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      json: {
        nombre: taza.nombre,
        categoriaId: taza.categoriaId,
        precioBase: taza.precioBase,
        descuentoPct: 100,
      },
    });
    assert.equal(badDisc.status, 400);

    // Apply 20% OFF to taza
    const applyDisc = await httpReq(`/api/masters/products/${taza.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      json: {
        nombre: taza.nombre,
        categoriaId: taza.categoriaId,
        precioBase: 10000,
        descuentoPct: 20,
      },
    });
    assert.equal(applyDisc.status, 200);
    assert.equal(applyDisc.data.product.descuentoPct, 20);

    // Public catalog exposes descuentoPct: 20
    const catalogRes = await httpReq('/api/catalog');
    assert.equal(catalogRes.status, 200);
    const catTaza = catalogRes.data.products.find((p) => p.codigo === 'taza');
    assert.equal(catTaza.descuentoPct, 20);

    // Create an order with a variant that has an extraPrice (e.g. magica +2000 -> list 12000 -> 20% OFF = 9600)
    const magicaVar = taza.variantes.find((v) => v.codigo === 'magica') ?? taza.variantes[0];
    const payMethods = (await httpReq('/api/masters/payment-methods', { cookie: adminCookie })).data
      .paymentMethods;
    const noDiscPay = payMethods.find((m) => m.activo && m.descuentoPct === 0) ?? payMethods[0];

    const orderRes = await httpReq('/api/transactions', {
      method: 'POST',
      cookie: adminCookie,
      json: {
        clienteNombre: 'Compra Promocional',
        clienteEmail: 'promo@pfstudio.test',
        metodoPagoId: noDiscPay.id,
        items: [{ varianteId: magicaVar.id, cantidad: 2 }],
      },
    });
    assert.equal(orderRes.status, 201);
    const expectedUnit = Math.round((10000 + magicaVar.extraPrice) * 0.8);
    assert.equal(orderRes.data.transaction.items[0].precioUnitario, expectedUnit);
    assert.equal(orderRes.data.transaction.subtotal, expectedUnit * 2);

    // Admin removes discount (0%) and restores original base price via batch "Aplicar Descuentos" endpoint
    const botella = listRes.data.products.find((p) => p.codigo === 'botella');
    assert.ok(botella, 'Debe existir el producto semilla botella');

    // /panel/productos requires admin session
    const unauthProductosPage = await httpReq('/panel/productos');
    assert.equal(unauthProductosPage.status, 302);
    const adminProductosPage = await httpReq('/panel/productos', { cookie: adminCookie });
    assert.equal(adminProductosPage.status, 200);

    // Batch apply 15% OFF to both taza and botella
    const batchApply = await httpReq('/api/masters/products/discounts', {
      method: 'PATCH',
      cookie: adminCookie,
      json: { productIds: [taza.id, botella.id], descuentoPct: 15 },
    });
    assert.equal(batchApply.status, 200);
    assert.equal(
      batchApply.data.products.find((p) => p.id === taza.id)?.descuentoPct,
      15,
    );
    assert.equal(
      batchApply.data.products.find((p) => p.id === botella.id)?.descuentoPct,
      15,
    );

    // Clear batch discounts and restore original taza price
    const batchClear = await httpReq('/api/masters/products/discounts', {
      method: 'PATCH',
      cookie: adminCookie,
      json: { productIds: [taza.id, botella.id], descuentoPct: 0 },
    });
    assert.equal(batchClear.status, 200);

    const clearDisc = await httpReq(`/api/masters/products/${taza.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      json: {
        nombre: taza.nombre,
        categoriaId: taza.categoriaId,
        precioBase: taza.precioBase,
        descuentoPct: 0,
      },
    });
    assert.equal(clearDisc.status, 200);
    assert.equal(clearDisc.data.product.descuentoPct, 0);
  });
});


describe('Security hardening regressions', () => {
  it('CSP allows only exact build-generated inline script hashes', () => {
    const body = 'console.log("trusted");';
    const h = staticHtmlSecurityHeaders({'Content-Security-Policy': "default-src 'self'; script-src 'self'; object-src 'none'"}, '<script>' + body + '</script>');
    const hash = crypto.createHash('sha256').update(body).digest('base64');
    assert.ok(h['Content-Security-Policy'].includes("'sha256-" + hash + "'"));
    assert.doesNotMatch(h['Content-Security-Policy'], /unsafe-inline/);
  });
  it('rejects malformed cookies and ambiguous input', () => {
    const token = 'a'.repeat(64);
    const signed = signValue(token, 'test-secret');
    assert.equal(verifySignedValue(signed, 'test-secret'), token);
    assert.equal(verifySignedValue(signed + 'zz', 'test-secret'), null);
    for (const value of [true, [], [1], {}, '0x12']) assert.throws(() => validateNumberRange(value, 'Número'));
    for (const value of ['/images/%2e%2e/private.svg', 'javascript:alert(1)', 'https://user:pass@example.com/a.png']) assert.throws(() => validateSafeImageUrl(value));
  });
  it('does not evict an active rate limit bucket under key pressure', () => {
    const limiter = createRateLimiter({maxTrackedKeys:2});
    const limit = {max:1, windowMs:60000};
    limiter.consume('a', limit);
    limiter.consume('b', limit);
    assert.throws(() => limiter.consume('c', limit), {status:429});
    assert.throws(() => limiter.consume('a', limit), {status:429});
  });
  it('production rejects insecure deployment settings', () => {
    const env = {NODE_ENV:'production', APP_URL:'https://pfstudio.ar', SESSION_SECRET:crypto.randomBytes(32).toString('hex'), ADMIN_DEFAULT_PASSWORD:'AdminStrongPassword1!'};
    assert.throws(() => getEnvConfig({...env, APP_URL:'http://pfstudio.ar'}), /APP_URL/);
    assert.throws(() => getEnvConfig({...env, SMTP_REQUIRE_TLS:'false'}), /TLS/);
    assert.throws(() => getEnvConfig({...env, DATABASE_SSL_REJECT_UNAUTHORIZED:'false'}), /TLS/);
    assert.throws(() => getEnvConfig({...env, SESSION_SECRET:'reemplazar_con_clave_aleatoria_de_al_menos_64_caracteres_hex'}), /SESSION_SECRET/);
  });
});


describe('Authentication HTML security', () => {
  it('does not submit credentials via the URL before React hydrates', () => {
    // Some auth states intentionally render no form until hydration.
    // Verify both compiled HTML and component markup for those deferred forms.
    for (const route of ['acceso','recuperar-clave']) {
      const html = fs.readFileSync(path.join(process.cwd(),'dist',route,'index.html'),'utf8');
      for (const form of html.matchAll(/<form\b[^>]*>/gi)) assert.match(form[0], /\bmethod=["']post["']/i);
    }
    for (const file of ['AuthSlideView.tsx','PasswordResetView.tsx']) {
      const source = fs.readFileSync(path.join(process.cwd(),'src/features/auth/view',file),'utf8');
      const forms = [...source.matchAll(/<form\b[^>]*>/gi)];
      assert.ok(forms.length > 0);
      for (const form of forms) assert.match(form[0], /\bmethod=["']post["']/i);
    }
  });
});


describe('PostgreSQL TLS production configuration', () => {
  it('forces certificate and hostname verification for remote databases', () => {
    const config = {isProduction:true,databaseSsl:false,databaseRejectUnauthorized:true};
    for (const suffix of ['', '?sslmode=require','?sslmode=verify-ca&uselibpqcompat=true']) {
      const options = buildPostgresPoolOptions('postgresql://db.example.test/pfstudio'+suffix,config);
      const url = new URL(options.connectionString);
      assert.equal(url.searchParams.get('sslmode'),'verify-full');
      assert.equal(url.searchParams.has('uselibpqcompat'),false);
      const actual = new pg.Client(options).connectionParameters;
      assert.ok(actual.ssl);
      assert.notEqual(actual.ssl.rejectUnauthorized,false);
      assert.equal(actual.ssl.checkServerIdentity,undefined);
    }
    for (const suffix of ['?sslmode=disable','?sslmode=prefer','?sslmode=no-verify','?ssl=false','?sslmode=require&sslmode=disable','?host=other.example.test','?SSLMODE=disable']) {
      assert.throws(()=>buildPostgresPoolOptions('postgresql://db.example.test/pfstudio'+suffix,config));
    }
    assert.equal(buildPostgresPoolOptions('postgresql://127.0.0.1/pfstudio',config).ssl,false);
    assert.equal(buildPostgresPoolOptions('postgresql://127.0.0.1/pfstudio',{...config,databaseSsl:true}).ssl.rejectUnauthorized,true);
  });
});
