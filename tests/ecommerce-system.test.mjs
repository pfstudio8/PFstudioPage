import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createDatabase, translateSqlForPg } from '../server/db.mjs';
import { dispatchEmail } from '../server/mailer.mjs';
import { createProductionServer } from '../server/start.mjs';

const TEST_ENV = {
  APP_URL: 'http://localhost:4321',
  SESSION_SECRET: 'test_super_secret_key_for_pfstudio_verification_suite_123456',
  ADMIN_DEFAULT_NAME: 'Admin Principal',
  ADMIN_DEFAULT_EMAIL: 'admin@pfstudio.ar',
  ADMIN_DEFAULT_PASSWORD: 'Admin123!Test',
  SMTP_HOST: '',
  SMTP_USER: '',
  SMTP_PASS: '',
};

let db;
let server;
let baseUrl;

async function httpReq(urlPath, { method = 'GET', json, cookie = '' } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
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

    const check = await httpReq(`/api/auth/reset-password?token=${encodeURIComponent(resetToken)}`);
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

    // Cliente user cannot access /panel/usuarios (302) or /api/users (403)
    const clientUsersPage = await httpReq('/panel/usuarios', { cookie: clientCookie });
    assert.equal(clientUsersPage.status, 302);
    assert.match(clientUsersPage.headers.get('location') || '', /acceso_denegado=usuarios/);

    const clientUsersApi = await httpReq('/api/users', { cookie: clientCookie });
    assert.equal(clientUsersApi.status, 403);

    // Cliente user CAN access /panel/mis-pedidos (if dist exists, 200) and /api/transactions?scope=mine
    const clientTxApi = await httpReq('/api/transactions?scope=mine', { cookie: clientCookie });
    assert.equal(clientTxApi.status, 200);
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

    // Create a second admin -> now modifying the 2nd admin IS allowed, and soft-deleting it leaves 1 protected admin again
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
    assert.equal(secondAdmin.status, 201);

    // Soft-delete second admin -> works
    const softDel2 = await httpReq(`/api/users/${secondAdmin.data.user.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(softDel2.status, 200);
    assert.equal(softDel2.data.user.activo, 0);

    // Soft-deleted user cannot log in
    const deletedLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: 'admin2@pfstudio.ar', password: 'Admin2Password!' },
    });
    assert.equal(deletedLogin.status, 403);

    // Restore soft-deleted user
    const restored2 = await httpReq(`/api/users/${secondAdmin.data.user.id}/restore`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(restored2.status, 200);
    assert.equal(restored2.data.user.activo, 1);

    // Create custom profile & assign specific modules
    const modsRes = await httpReq('/api/modules', { cookie: adminCookie });
    const dashMod = modsRes.data.modules.find((m) => m.codigo === 'dashboard');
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
    assert.equal(newProf.status, 201);
    assert.equal(newProf.data.profile.moduloIds.length, 2);

    // Assign custom profile to Lucia and verify dynamic route/API permission update
    const luciaUser = usersRes.data.users.find((u) => u.email === 'lucia@pfstudio.test');
    const assignRes = await httpReq(`/api/users/${luciaUser.id}/profile`, {
      method: 'PATCH',
      cookie: adminCookie,
      json: { perfilId: newProf.data.profile.id },
    });
    assert.equal(assignRes.status, 200);

    const luciaMasters = await httpReq('/api/masters/categories', { cookie: clientCookie });
    assert.equal(luciaMasters.status, 200);
    const luciaStillNoUsers = await httpReq('/api/users', { cookie: clientCookie });
    assert.equal(luciaStillNoUsers.status, 403);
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

    // System admin profile cannot be soft-deleted
    const delAdminProf = await httpReq(`/api/profiles/${adminProfile.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(delAdminProf.status, 409);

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

  it('12. Admin no verificado no desprotege al admin único ni queda bloqueado para editar/verificar', async () => {
    const freshDb = await createDatabase(':memory:', TEST_ENV);
    const freshSrv = createProductionServer({
      db: freshDb,
      envOverrides: TEST_ENV,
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
      const login = await req('/api/auth/login', {
        method: 'POST',
        json: { email: TEST_ENV.ADMIN_DEFAULT_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
      });
      assert.equal(login.status, 200);
      const cookie = login.cookiePair;

      const profiles = (await req('/api/profiles', { cookie })).data.profiles;
      const adminProf = profiles.find((p) => p.codigo === 'admin');

      // Create an UNVERIFIED 2nd admin
      const unverifiedAdmin = await req('/api/users', {
        method: 'POST',
        cookie,
        json: {
          nombre: 'Admin Pendiente',
          email: 'pendiente@pfstudio.ar',
          password: 'AdminPending1!',
          confirmPassword: 'AdminPending1!',
          perfilId: adminProf.id,
          emailVerificado: false,
        },
      });
      assert.equal(unverifiedAdmin.status, 201);

      // List users: primary verified admin IS sole admin; unverified admin is NOT
      const list = (await req('/api/users', { cookie })).data.users;
      const primary = list.find((u) => u.email === TEST_ENV.ADMIN_DEFAULT_EMAIL);
      const pending = list.find((u) => u.email === 'pendiente@pfstudio.ar');
      assert.equal(primary.esUnicoAdmin, true);
      assert.equal(pending.esUnicoAdmin, false);

      // Primary sole admin MUST still be blocked (409)
      const editPrimary = await req(`/api/users/${primary.id}`, {
        method: 'PUT',
        cookie,
        json: { nombre: 'Cambio Bloqueado', email: primary.email, perfilId: adminProf.id },
      });
      assert.equal(editPrimary.status, 409);

      // Unverified 2nd admin MUST be editable (e.g., to mark verified) — no deadlock!
      const verifyPending = await req(`/api/users/${pending.id}`, {
        method: 'PUT',
        cookie,
        json: {
          nombre: 'Admin Pendiente Verificado',
          email: pending.email,
          perfilId: adminProf.id,
          emailVerificado: true,
        },
      });
      assert.equal(verifyPending.status, 200);

      // Now there are 2 verified admins -> neither is sole admin
      const listAfter = (await req('/api/users', { cookie })).data.users;
      assert.equal(listAfter.find((u) => u.id === primary.id).esUnicoAdmin, false);
      assert.equal(listAfter.find((u) => u.id === pending.id).esUnicoAdmin, false);
    } finally {
      await new Promise((resolve) => freshSrv.close(resolve));
      await freshDb.close();
    }
  });

  it('13. Aislamiento de datos en /api/dashboard, restricción de simularFalloRollback y fallback sin módulo dashboard', async () => {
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
    const modsRes = await httpReq('/api/modules', { cookie: freshAdminCookie });
    const misPedidosMod = modsRes.data.modules.find((m) => m.codigo === 'mis_pedidos');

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
    const isolatedCookie = cLogin.cookiePair;

    // Dashboard for cliente MUST NOT leak global user counts or other users' transaction logs
    const dashRes = await httpReq('/api/dashboard', { cookie: isolatedCookie });
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.data.stats.scope, 'personal');
    assert.equal(dashRes.data.stats.usuariosActivos, null);
    assert.equal(dashRes.data.stats.pedidosConfirmados, 0);
    assert.equal(dashRes.data.stats.recentLogs.length, 0);
    assert.equal(dashRes.data.recentEmails.length, 0);

    // Cliente passing simularFalloRollback=true MUST be ignored (order succeeds normally)
    const prods = (await httpReq('/api/masters/products', { cookie: isolatedCookie })).data.products;
    const pays = (await httpReq('/api/masters/payment-methods', { cookie: isolatedCookie })).data.paymentMethods;
    const varId = prods[0].variantes[0].id;
    const clientOrder = await httpReq('/api/transactions', {
      method: 'POST',
      cookie: isolatedCookie,
      json: {
        clienteNombre: 'Cliente Aislado',
        clienteEmail: 'aislado@pfstudio.test',
        metodoPagoId: pays[0].id,
        simularFalloRollback: true,
        items: [{ varianteId: varId, cantidad: 1 }],
      },
    });
    assert.equal(clientOrder.status, 201);

    // Profile with ONLY mis_pedidos (no dashboard) hitting /panel/usuarios redirects to /panel/mis-pedidos
    const soloOrdersProf = await httpReq('/api/profiles', {
      method: 'POST',
      cookie: freshAdminCookie,
      json: {
        codigo: 'solo_pedidos',
        nombre: 'Solo Pedidos',
        moduloIds: [misPedidosMod.id],
      },
    });
    assert.equal(soloOrdersProf.status, 201);

    await httpReq(`/api/users/${cUser.data.user.id}/profile`, {
      method: 'PATCH',
      cookie: freshAdminCookie,
      json: { perfilId: soloOrdersProf.data.profile.id },
    });

    const deniedRes = await httpReq('/panel/usuarios/index.html', { cookie: isolatedCookie });
    assert.equal(deniedRes.status, 302);
    assert.equal(deniedRes.headers.get('location'), '/panel/mis-pedidos?acceso_denegado=usuarios');
  });

  it('14. Integridad referencial en reactivación lógica (usuario con perfil inactivo y producto con categoría inactiva)', async () => {
    const adminLogin = await httpReq('/api/auth/login', {
      method: 'POST',
      json: { email: TEST_ENV.ADMIN_DEFAULT_EMAIL, password: TEST_ENV.ADMIN_DEFAULT_PASSWORD },
    });
    const cookie = adminLogin.cookiePair;

    // A) Profile + User restore integrity
    const tempProf = await httpReq('/api/profiles', {
      method: 'POST',
      cookie,
      json: { codigo: 'temp_prof', nombre: 'Perfil Temporal', moduloIds: [] },
    });
    const tempUser = await httpReq('/api/users', {
      method: 'POST',
      cookie,
      json: {
        nombre: 'Usuario Temporal',
        email: 'tempuser@pfstudio.test',
        password: 'TempPassword1!',
        confirmPassword: 'TempPassword1!',
        perfilId: tempProf.data.profile.id,
        emailVerificado: true,
      },
    });
    // Soft delete user, then soft delete profile
    assert.equal((await httpReq(`/api/users/${tempUser.data.user.id}`, { method: 'DELETE', cookie })).status, 200);
    assert.equal((await httpReq(`/api/profiles/${tempProf.data.profile.id}`, { method: 'DELETE', cookie })).status, 200);
    // Restoring user while profile is inactive MUST be rejected (409)
    const restoreUserFail = await httpReq(`/api/users/${tempUser.data.user.id}/restore`, {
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
        const res = await dispatchEmail(
          db,
          {
            smtp: {
              host: '127.0.0.1',
              port,
              secure: false,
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
});
