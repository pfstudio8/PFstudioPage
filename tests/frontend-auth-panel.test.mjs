import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, it } from 'node:test';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const requireFromWorkspace = createRequire(import.meta.url);
const ROOT_DIR = process.cwd();

async function loadAuthControllerModule() {
  const result = await esbuild.build({
    entryPoints: [path.resolve(ROOT_DIR, 'src/features/auth/controller/auth.controller.ts')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    tsconfig: path.resolve(ROOT_DIR, 'tsconfig.json'),
    external: ['react', 'react-dom', 'lucide-react'],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('require', 'exports', 'module', code);
  fn(requireFromWorkspace, mod.exports, mod);
  return mod.exports;
}

async function loadComponentWithAuthState(entryRelativePath, authStateProvider) {
  const result = await esbuild.build({
    entryPoints: [path.resolve(ROOT_DIR, entryRelativePath)],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    tsconfig: path.resolve(ROOT_DIR, 'tsconfig.json'),
    external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react'],
    plugins: [
      {
        name: 'mock-auth-hooks',
        setup(build) {
          build.onResolve({ filter: /^@features\/auth$/ }, () => ({
            path: '@features/auth',
            namespace: 'mock-auth',
          }));
          build.onResolve({ filter: /^\.\.\/controller\/auth\.controller$/ }, () => ({
            path: '../controller/auth.controller',
            namespace: 'mock-auth-controller',
          }));
          build.onLoad({ filter: /.*/, namespace: 'mock-auth' }, () => ({
            contents: `
              export { getDefaultAuthorizedRoute, userHasModule } from './src/features/auth/model/auth.model.ts';
              export function useAuthSession() {
                return globalThis.__PF_TEST_AUTH_STATE__();
              }
            `,
            loader: 'ts',
            resolveDir: ROOT_DIR,
          }));
          build.onLoad({ filter: /.*/, namespace: 'mock-auth-controller' }, () => ({
            contents: `
              export function useAuthSession() {
                return globalThis.__PF_TEST_AUTH_STATE__();
              }
              export async function verifyEmailOtpAccount() {
                return { ok: true, email: 'test@pfstudio.test', nombre: 'Test' };
              }
            `,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const fn = new Function('require', 'exports', 'module', code);
  fn(requireFromWorkspace, mod.exports, mod);
  globalThis.__PF_TEST_AUTH_STATE__ = authStateProvider;
  return mod.exports.default;
}

function createWindowMock(pathname = '/') {
  const storage = new Map();
  const assignedUrls = [];
  const replacedUrls = [];

  return {
    assignedUrls,
    replacedUrls,
    window: {
      location: {
        origin: 'http://localhost:4321',
        pathname,
        search: '',
        assign(url) {
          assignedUrls.push(url);
        },
        replace(url) {
          replacedUrls.push(url);
        },
      },
      localStorage: {
        getItem(key) {
          return storage.has(key) ? storage.get(key) : null;
        },
        setItem(key, value) {
          storage.set(key, String(value));
        },
        removeItem(key) {
          storage.delete(key);
        },
      },
      addEventListener() {},
      removeEventListener() {},
    },
  };
}

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));
  for (let i = 0; i < rounds; i++) {
    await Promise.resolve();
  }
}

describe('Frontend auth logout transition & PanelShell brand navigation', () => {
  it('1. logoutAccount() en "/" completa logoutReq, activa exiting y limpia transition a null sin quedar bloqueado', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    const winMock = createWindowMock('/');
    globalThis.window = winMock.window;

    let fetchCalls = 0;
    globalThis.fetch = async (url, init) => {
      fetchCalls += 1;
      assert.equal(url, '/api/auth/logout');
      assert.equal(init.method, 'POST');
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const auth = await loadAuthControllerModule();
      const observedTransitions = [];
      const unsubscribe = auth.subscribeAuthSession(() => {
        const snap = auth.getAuthSessionSnapshot();
        observedTransitions.push(snap.transition ? { ...snap.transition } : null);
      });

      auth.logoutAccount();

      // Immediately enters logout transition
      const snapStart = auth.getAuthSessionSnapshot();
      assert.equal(snapStart.transition?.kind, 'logout');
      assert.equal(snapStart.transition?.exiting, false);
      assert.equal(fetchCalls, 1);

      // Advance past AUTH_LOADER_DURATION_MS (1400ms) and settle logoutReq microtasks
      t.mock.timers.tick(1400);
      await flushMicrotasks();

      const snapExiting = auth.getAuthSessionSnapshot();
      assert.equal(snapExiting.user, null);
      assert.equal(snapExiting.transition?.kind, 'logout');
      assert.equal(snapExiting.transition?.exiting, true, 'Debe iniciar fase de salida (exiting=true) en "/"');
      assert.deepEqual(winMock.assignedUrls, [], 'No debe navegar fuera de "/"');

      // Advance past AUTH_LOADER_EXIT_MS (280ms)
      t.mock.timers.tick(280);
      const snapDone = auth.getAuthSessionSnapshot();
      assert.equal(snapDone.transition, null, 'AuthLoaderView debe desmontarse (transition=null)');

      unsubscribe();
      assert.ok(observedTransitions.some((tr) => tr?.exiting === true));
      assert.equal(observedTransitions.at(-1), null);
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('2. logoutAccount() en "/" espera a que termine un logoutReq lento o con error antes de desmontar el loader', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    const winMock = createWindowMock('/');
    globalThis.window = winMock.window;

    let rejectLogout;
    globalThis.fetch = () =>
      new Promise((_, reject) => {
        rejectLogout = reject;
      });

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const auth = await loadAuthControllerModule();
      auth.logoutAccount();

      // After loader duration, logoutReq is still pending -> transition must stay active (not exiting yet)
      t.mock.timers.tick(1400);
      await flushMicrotasks();
      assert.equal(auth.getAuthSessionSnapshot().transition?.exiting, false);

      // Even if logoutReq fails with a network error, loader must still exit and clean up cleanly
      rejectLogout(new Error('Network down'));
      await flushMicrotasks();
      assert.equal(auth.getAuthSessionSnapshot().transition?.exiting, true);

      t.mock.timers.tick(280);
      assert.equal(auth.getAuthSessionSnapshot().transition, null);
      assert.deepEqual(winMock.assignedUrls, []);
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('3. logoutAccount() desde "/panel/usuarios" y logoutAccount("/acceso") navegan tras completar logoutReq', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;

    let resolveLogout;
    const setupFetch = () => {
      globalThis.fetch = () =>
        new Promise((resolve) => {
          resolveLogout = () =>
            resolve(
              new Response(JSON.stringify({ ok: true }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }),
            );
        });
    };

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      // Case A: no redirectPath from /panel/usuarios -> redirects to /acceso
      const winPanel = createWindowMock('/panel/usuarios');
      globalThis.window = winPanel.window;
      setupFetch();

      const authPanel = await loadAuthControllerModule();
      authPanel.logoutAccount();
      t.mock.timers.tick(1400);
      await flushMicrotasks();
      assert.deepEqual(winPanel.assignedUrls, [], 'No debe navegar antes de que termine logoutReq');

      resolveLogout();
      await flushMicrotasks();
      assert.deepEqual(winPanel.assignedUrls, ['/acceso']);

      // Case B: explicit redirectPath
      const winExplicit = createWindowMock('/');
      globalThis.window = winExplicit.window;
      setupFetch();

      const authExplicit = await loadAuthControllerModule();
      authExplicit.logoutAccount('/acceso');
      t.mock.timers.tick(1400);
      await flushMicrotasks();
      assert.deepEqual(winExplicit.assignedUrls, []);

      resolveLogout();
      await flushMicrotasks();
      assert.deepEqual(winExplicit.assignedUrls, ['/acceso']);
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('4. PanelShell enlaza el logo de marca al módulo principal permitido del usuario en lugar de hardcodear /panel', async () => {
    let currentState = null;
    const PanelShell = await loadComponentWithAuthState(
      'src/features/panel/view/PanelShell.tsx',
      () => currentState,
    );

    try {
      // Case A: User WITHOUT dashboard module (only mis_pedidos) -> brand logo links to /panel/mis-pedidos
      currentState = {
        hydrated: true,
        verifiedWithServer: true,
        transition: null,
        logoutAccount: () => {},
        user: {
          id: 10,
          name: 'Admin Panel',
          email: 'facundoesquivel03@gmail.com',
          emailVerificado: true,
          perfil: { id: 1, codigo: 'admin', nombre: 'Administrador' },
          modulos: [
            {
              id: 6,
              codigo: 'mis_pedidos',
              nombre: 'Mis pedidos',
              descripcion: '',
              ruta: '/panel/mis-pedidos',
              icono: 'shopping-bag',
              orden: 6,
            },
          ],
        },
      };

      const htmlNoDashboard = renderToStaticMarkup(
        React.createElement(
          PanelShell,
          { requiredModule: 'mis_pedidos', title: 'Mis pedidos', subtitle: 'Historial' },
          React.createElement('div', null, 'Contenido'),
        ),
      );
      const headerMatchNoDash = htmlNoDashboard.match(/<header[^>]*>[\s\S]*?<\/header>/);
      assert.ok(headerMatchNoDash, 'Debe renderizar el header de PanelShell');
      assert.match(
        headerMatchNoDash[0],
        /<a href="\/panel\/mis-pedidos"[^>]*>[\s\S]*?PFstudio/,
        'El logo de marca debe enlazar a /panel/mis-pedidos cuando el perfil no tiene dashboard',
      );
      assert.doesNotMatch(
        headerMatchNoDash[0],
        /href="\/panel"/,
        'No debe existir un enlace hardcodeado a /panel para usuarios sin módulo dashboard',
      );

      // Case B: User WITH dashboard module -> brand logo links to /panel
      currentState = {
        ...currentState,
        user: {
          ...currentState.user,
          modulos: [
            {
              id: 2,
              codigo: 'usuarios',
              nombre: 'Usuarios',
              descripcion: '',
              ruta: '/panel/usuarios',
              icono: 'users',
              orden: 2,
            },
            {
              id: 1,
              codigo: 'dashboard',
              nombre: 'Resumen',
              descripcion: '',
              ruta: '/panel',
              icono: 'layout-dashboard',
              orden: 1,
            },
          ],
        },
      };

      const htmlWithDashboard = renderToStaticMarkup(
        React.createElement(
          PanelShell,
          { requiredModule: 'usuarios', title: 'Usuarios', subtitle: 'ABM' },
          React.createElement('div', null, 'Contenido'),
        ),
      );
      const headerMatchWithDash = htmlWithDashboard.match(/<header[^>]*>[\s\S]*?<\/header>/);
      assert.ok(headerMatchWithDash);
      assert.match(
        headerMatchWithDash[0],
        /<a href="\/panel"[^>]*>[\s\S]*?PFstudio/,
        'El logo de marca debe enlazar al módulo dashboard (/panel) cuando está permitido',
      );
    } finally {
      delete globalThis.__PF_TEST_AUTH_STATE__;
    }
  });

  it('5. refreshSessionFromServer() en vuelo no resucita una sesión cerrada ni pisa un login reciente', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    const winMock = createWindowMock('/');
    globalThis.window = winMock.window;

    let resolveFirstMe;
    let meCalls = 0;
    globalThis.fetch = (url) => {
      if (url === '/api/auth/me') {
        meCalls += 1;
        if (meCalls === 1) {
          return new Promise((resolve) => {
            resolveFirstMe = resolve;
          });
        }
        return Promise.resolve(
          new Response(JSON.stringify({ authenticated: false, user: null }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/auth/logout') {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/auth/login') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              user: {
                id: 7,
                nombre: 'Nuevo Usuario',
                email: 'nuevo@pfstudio.test',
                emailVerificado: true,
                perfil: { id: 3, codigo: 'cliente', nombre: 'Cliente' },
                modulos: [],
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const auth = await loadAuthControllerModule();

      // Case A: /api/auth/me starts before logoutAccount() and resolves AFTER logout finishes
      const staleRefresh = auth.refreshSessionFromServer();
      auth.logoutAccount();
      t.mock.timers.tick(1400);
      await flushMicrotasks();
      t.mock.timers.tick(280);

      assert.equal(auth.getAuthSessionSnapshot().user, null);
      assert.equal(auth.getAuthSessionSnapshot().transition, null);

      resolveFirstMe(
        new Response(
          JSON.stringify({
            authenticated: true,
            user: {
              id: 1,
              nombre: 'Admin Anterior',
              email: 'admin@pfstudio.test',
              emailVerificado: true,
              perfil: { id: 1, codigo: 'admin', nombre: 'Admin' },
              modulos: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      await staleRefresh;
      await flushMicrotasks();

      assert.equal(
        auth.getAuthSessionSnapshot().user,
        null,
        'Un /api/auth/me viejo nunca debe resucitar al usuario tras logout',
      );
      assert.equal(
        winMock.window.localStorage.getItem('pfstudio_auth_session_v1'),
        null,
        'Un /api/auth/me viejo nunca debe volver a escribir en localStorage tras logout',
      );

      // A subsequent refreshSessionFromServer() must perform a new request rather than reusing the stale promise
      await auth.refreshSessionFromServer();
      assert.equal(meCalls, 2);

      // Case B: stale unauthenticated /api/auth/me resolves AFTER loginAccount() succeeds
      let resolveStaleUnauthMe;
      globalThis.fetch = (url) => {
        if (url === '/api/auth/me') {
          return new Promise((resolve) => {
            resolveStaleUnauthMe = resolve;
          });
        }
        if (url === '/api/auth/login') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                user: {
                  id: 7,
                  nombre: 'Nuevo Usuario',
                  email: 'nuevo@pfstudio.test',
                  emailVerificado: true,
                  perfil: { id: 3, codigo: 'cliente', nombre: 'Cliente' },
                  modulos: [],
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      const staleUnauthRefresh = auth.refreshSessionFromServer();
      const loginRes = await auth.loginAccount('nuevo@pfstudio.test', 'Pass1234!', true);
      assert.equal(loginRes.ok, true);

      resolveStaleUnauthMe(
        new Response(JSON.stringify({ authenticated: false, user: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      await staleUnauthRefresh;

      t.mock.timers.tick(1400);
      await flushMicrotasks();
      assert.equal(auth.getAuthSessionSnapshot().user?.id, 7);
      assert.match(winMock.window.localStorage.getItem('pfstudio_auth_session_v1'), /^active:\d+$/);
      t.mock.timers.tick(280);
      assert.equal(auth.getAuthSessionSnapshot().transition, null);
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('6. Doble clic o re-disparo rápido de logoutAccount() envía una sola petición POST /api/auth/logout', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    const winMock = createWindowMock('/');
    globalThis.window = winMock.window;

    let logoutCalls = 0;
    globalThis.fetch = async (url, init) => {
      assert.equal(url, '/api/auth/logout');
      assert.equal(init.method, 'POST');
      logoutCalls += 1;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const auth = await loadAuthControllerModule();
      auth.logoutAccount();
      auth.logoutAccount(); // Rapid double click during active transition
      assert.equal(logoutCalls, 1);

      t.mock.timers.tick(1400);
      await flushMicrotasks();
      assert.equal(auth.getAuthSessionSnapshot().transition?.exiting, true);

      // Calling logout again during exiting phase must also be a no-op
      auth.logoutAccount();
      assert.equal(logoutCalls, 1);

      t.mock.timers.tick(280);
      assert.equal(auth.getAuthSessionSnapshot().transition, null);
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('7. AuthLoaderView renderiza las 8 letras PFSTUDIO en órbita con sentidos distintos y fade-out limpio', async () => {
    let currentState = null;
    const AuthLoaderView = await loadComponentWithAuthState(
      'src/features/auth/view/AuthLoaderView.tsx',
      () => currentState,
    );

    try {
      currentState = { transition: { kind: 'login', userName: 'Facundo', exiting: false } };
      const htmlLogin = renderToStaticMarkup(React.createElement(AuthLoaderView));
      assert.match(htmlLogin, /pf-orbit-enter/);
      assert.match(htmlLogin, /opacity-100/);
      assert.match(htmlLogin, /pf-orbit-forward/);
      assert.match(htmlLogin, /pf-orbit-slot/);
      assert.doesNotMatch(htmlLogin, /300 DPI|CALIBRANDO ACCESO|CACHÉ LIMPIA/i);
      for (const ch of ['P', 'F', 'S', 'T', 'U', 'D', 'I', 'O']) {
        assert.match(
          htmlLogin,
          new RegExp(`data-pf-letter="${ch}"`),
          `Debe renderizar la letra ${ch} del loader PFSTUDIO`,
        );
      }

      currentState = { transition: { kind: 'logout', userName: 'Ana', exiting: false } };
      const htmlLogout = renderToStaticMarkup(React.createElement(AuthLoaderView));
      assert.match(htmlLogout, /pf-orbit-enter/);
      assert.match(htmlLogout, /pf-orbit-reverse/);
      assert.match(htmlLogout, /pf-orbit-slot/);
      assert.doesNotMatch(htmlLogout, /DESCONECTANDO|CACHÉ LIMPIA/i);

      currentState = { transition: { kind: 'logout', userName: 'Ana', exiting: true } };
      const htmlExiting = renderToStaticMarkup(React.createElement(AuthLoaderView));
      assert.match(htmlExiting, /opacity-0 pointer-events-none/);
      assert.doesNotMatch(
        htmlExiting,
        /pf-orbit-enter/,
        'No debe mantener pf-orbit-enter durante exiting o bloquearía opacity-0',
      );

      currentState = { transition: null };
      const htmlHidden = renderToStaticMarkup(React.createElement(AuthLoaderView));
      assert.equal(htmlHidden, '');
    } finally {
      delete globalThis.__PF_TEST_AUTH_STATE__;
    }
  });

  it('8. AuthNavButtonView muestra el botón "Panel" exclusivamente al admin y nunca a clientes', async () => {
    let currentState = null;
    const AuthNavButtonView = await loadComponentWithAuthState(
      'src/features/auth/view/AuthNavButtonView.tsx',
      () => currentState,
    );

    try {
      // Customer account (even if modulos were populated) MUST NOT render "Panel" or /panel links
      currentState = {
        hydrated: true,
        logoutAccount: () => {},
        user: {
          id: 11,
          name: 'Santiago Mora',
          email: 'santiago@pfstudio.test',
          emailVerificado: true,
          perfil: { id: 2, codigo: 'cliente', nombre: 'Cliente' },
          modulos: [],
        },
      };
      const htmlCliente = renderToStaticMarkup(React.createElement(AuthNavButtonView));
      assert.match(htmlCliente, /href="\/mi-perfil"/);
      assert.match(htmlCliente, /href="\/mis-pedidos"/);
      assert.match(htmlCliente, />Mi perfil</);
      assert.match(htmlCliente, />Mis pedidos</);
      assert.doesNotMatch(htmlCliente, /href="\/panel/);
      assert.doesNotMatch(htmlCliente, />Panel</);
      assert.doesNotMatch(htmlCliente, /\(Cliente\)/);

      // Admin account WITH modules DOES render "Panel" linking to authorized route + account menu
      currentState = {
        ...currentState,
        user: {
          id: 1,
          name: 'Facundo',
          email: 'facundoesquivel03@gmail.com',
          emailVerificado: true,
          perfil: { id: 1, codigo: 'admin', nombre: 'Administrador' },
          modulos: [
            {
              id: 1,
              codigo: 'dashboard',
              nombre: 'Resumen',
              descripcion: '',
              ruta: '/panel',
              icono: 'layout-dashboard',
              orden: 1,
            },
          ],
        },
      };
      const htmlAdmin = renderToStaticMarkup(React.createElement(AuthNavButtonView));
      assert.match(htmlAdmin, /href="\/panel"/);
      assert.match(htmlAdmin, />Panel</);
      assert.match(htmlAdmin, /href="\/mi-perfil"/);
      assert.match(htmlAdmin, /href="\/mis-pedidos"/);
      const compactAdmin = renderToStaticMarkup(React.createElement(AuthNavButtonView, { compact: true }));
      assert.match(compactAdmin, /aria-label="Mi cuenta"/);
      assert.match(compactAdmin, /href="\/panel"/);
      assert.match(compactAdmin, /Panel de administración/);
      assert.doesNotMatch(compactAdmin, />Panel</);
      assert.match(compactAdmin, /href="\/mis-pedidos"/);
    } finally {
      delete globalThis.__PF_TEST_AUTH_STATE__;
    }
  });

  it('9. AuthSlideView no emite <link rel="preload"> en SSR (evita hydration mismatch en React 19 + Astro)', async () => {
    let currentState = null;
    const AuthSlideView = await loadComponentWithAuthState(
      'src/features/auth/view/AuthSlideView.tsx',
      () => currentState,
    );

    try {
      currentState = {
        user: null,
        hydrated: false,
        verifiedWithServer: false,
        transition: null,
        loginAccount: async () => ({ ok: false, error: 'test' }),
        registerAccount: async () => ({ ok: false, error: 'test' }),
        logoutAccount: () => {},
        refreshSessionFromServer: async () => null,
      };
      const html = renderToStaticMarkup(React.createElement(AuthSlideView));
      assert.doesNotMatch(
        html,
        /<link\b[^>]*rel="preload"/i,
        'AuthSlideView no debe inyectar <link rel="preload"> antes del root <div> dentro de <astro-island>',
      );
      assert.match(html, /^<div class="min-h-screen/);
      assert.match(html, /class="access-card"/);
      assert.ok(html.indexOf('class="access-workspace"') < html.indexOf('class="access-stage"'), "Login a la izquierda, visual a la derecha");
      assert.doesNotMatch(html, /access-print-edition|access-print-cross|access-index/);
      assert.match(html, /class="studio-art-action"/);
      assert.match(html, /<section class="access-pane access-login" aria-label="Iniciar sesión">/);
      assert.match(html, /<section class="access-pane access-register" inert=""/);
      for (const id of ['login-email', 'login-pass', 'reg-email', 'reg-pass', 'reg-confirm', 'reg-name', 'reg-wa']) {
        assert.equal(html.split('id="' + id + '"').length, 2, 'Campo único ' + id);
        assert.ok(html.includes('for="' + id + '"'), 'Etiqueta asociada a ' + id);
      }
      assert.match(html, /autoComplete="current-password"/i);
      assert.match(html, /autoComplete="new-password"/i);
    } finally {
      delete globalThis.__PF_TEST_AUTH_STATE__;
    }
  });

  it('10. notification.controller encola alertas antes del montaje de Sonner y despacha inmediatamente luego', async () => {
    const prevWindow = globalThis.window;
    const winMock = createWindowMock('/');
    globalThis.window = winMock.window;

    try {
      const result = await esbuild.build({
        entryPoints: [path.resolve(ROOT_DIR, 'src/shared/ui/notifications/notification.controller.ts')],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node',
        tsconfig: path.resolve(ROOT_DIR, 'tsconfig.json'),
      });
      const mod = { exports: {} };
      new Function('require', 'exports', 'module', result.outputFiles[0].text)(
        requireFromWorkspace,
        mod.exports,
        mod,
      );

      // Before Toaster mounts: notification must be queued on window.__PF_SONNER_QUEUE__
      mod.exports.notifySuccess('Producto creado', 'Taza mágica agregada');
      assert.equal(globalThis.window.__PF_SONNER_QUEUE__?.length, 1);
      assert.equal(globalThis.window.__PF_SONNER_QUEUE__[0].title, 'Producto creado');

      // Once Toaster registers window.__PF_SONNER_EMIT__: emits immediately
      const received = [];
      globalThis.window.__PF_SONNER_EMIT__ = (item) => received.push(item);
      mod.exports.notifyError('Error de acceso', 'Contraseña incorrecta');
      assert.equal(received.length, 1);
      assert.equal(received[0].tone, 'error');
      assert.equal(received[0].title, 'Error de acceso');

      const onAction = () => {};
      mod.exports.notifySuccess('Agregado al carrito', 'Taza', {
        thumbnail: '/images/product-taza.jpg',
        groupKey: 'cart-add',
        actionLabel: 'Ver carrito',
        onAction,
      });
      assert.equal(received[1].thumbnail, '/images/product-taza.jpg');
      assert.equal(received[1].groupKey, 'cart-add');
      assert.equal(received[1].onAction, onAction);
      assert.ok(received[1].durationMs > globalThis.window.__PF_SONNER_QUEUE__[0].durationMs);
    } finally {
      globalThis.window = prevWindow;
    }
  });

  it('11. refreshSessionFromServer() falla cerrado en error de red/500 y logoutAccount() limpia pfstudio_cart_v1', async (t) => {
    const prevWindow = globalThis.window;
    const prevFetch = globalThis.fetch;
    const winMock = createWindowMock('/');
    winMock.window.localStorage.setItem(
      'pfstudio_auth_session_v1',
      JSON.stringify({
        id: 5,
        name: 'Cliente Cacheado',
        email: 'cache@pfstudio.test',
        emailVerificado: true,
        perfil: { id: 2, codigo: 'cliente', nombre: 'Cliente' },
        modulos: [],
      }),
    );
    winMock.window.localStorage.setItem('pfstudio_cart_v1', JSON.stringify([{ id: 1, qty: 2 }]));
    globalThis.window = winMock.window;

    globalThis.fetch = async (url) => {
      if (url === '/api/auth/me') {
        return new Response(JSON.stringify({ error: 'Service unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/auth/logout') {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const auth = await loadAuthControllerModule();
      const userAfterFail = await auth.refreshSessionFromServer();
      assert.equal(userAfterFail, null, 'Debe fallar cerrado si /api/auth/me devuelve error');
      assert.equal(auth.getAuthSessionSnapshot().user, null);
      assert.equal(winMock.window.localStorage.getItem('pfstudio_auth_session_v1'), null);

      auth.logoutAccount();
      t.mock.timers.tick(1400);
      await flushMicrotasks();
      t.mock.timers.tick(280);
      assert.equal(
        winMock.window.localStorage.getItem('pfstudio_cart_v1'),
        null,
        'logoutAccount() debe limpiar el carrito persistido en localStorage',
      );
    } finally {
      t.mock.timers.reset();
      globalThis.window = prevWindow;
      globalThis.fetch = prevFetch;
    }
  });

  it('12. sanitizeSameOriginRedirect bloquea open-redirects con backslash, protocol-relative y control chars', async () => {
    const prevWindow = globalThis.window;
    const winMock = createWindowMock('/acceso');
    globalThis.window = winMock.window;

    try {
      const result = await esbuild.build({
        entryPoints: [
          path.resolve(ROOT_DIR, 'src/features/auth/controller/useAuthFormController.ts'),
        ],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node',
        tsconfig: path.resolve(ROOT_DIR, 'tsconfig.json'),
        external: ['react', 'react-dom', 'lucide-react'],
      });
      const mod = { exports: {} };
      new Function('require', 'exports', 'module', result.outputFiles[0].text)(
        requireFromWorkspace,
        mod.exports,
        mod,
      );

      const { sanitizeSameOriginRedirect } = mod.exports;
      assert.equal(sanitizeSameOriginRedirect('/panel/mis-pedidos?tab=1'), '/panel/mis-pedidos?tab=1');
      assert.equal(sanitizeSameOriginRedirect('//evil.example/phish'), '');
      assert.equal(sanitizeSameOriginRedirect('/\\evil.example/phish'), '');
      assert.equal(sanitizeSameOriginRedirect('https://evil.example/phish'), '');
      assert.equal(sanitizeSameOriginRedirect('/\t/evil.example'), '');
      assert.equal(sanitizeSameOriginRedirect('/panel\r\nSet-Cookie: a=1'), '');
      assert.equal(sanitizeSameOriginRedirect(null), '');
    } finally {
      globalThis.window = prevWindow;
    }
  });

  it('13. calculateCartSummary, calculateWholesaleQuote, formatShortDateAR y drawer colapsable de PanelShell funcionan correctamente', async () => {
    const bundleCjs = async (entryRel) => {
      const result = await esbuild.build({
        entryPoints: [path.resolve(ROOT_DIR, entryRel)],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node',
        tsconfig: path.resolve(ROOT_DIR, 'tsconfig.json'),
        external: ['react', 'react-dom', 'lucide-react'],
      });
      const mod = { exports: {} };
      new Function('require', 'exports', 'module', result.outputFiles[0].text)(
        requireFromWorkspace,
        mod.exports,
        mod,
      );
      return mod.exports;
    };

    // Bloque 3: Cart wholesale tier + next tier + WhatsApp breakdown
    const cartModel = await bundleCjs('src/features/cart/model/cart.model.ts');
    const underTier = cartModel.calculateCartSummary({
      'taza::blanco': {
        key: 'taza::blanco',
        productId: 'taza',
        nombre: 'Taza Sublimada',
        variantId: 'blanco',
        variantLabel: 'Blanca',
        unitPrice: 10000,
        qty: 6,
        imagen: '/images/taza.webp',
      },
    });
    assert.equal(underTier.totalQty, 6);
    assert.equal(underTier.subtotal, 60000);
    assert.equal(underTier.discountPct, 0);
    assert.equal(underTier.finalTotal, 60000);
    assert.equal(underTier.nextTier?.minQty, 10);
    assert.equal(underTier.nextTier?.remaining, 4);

    const tier10 = cartModel.calculateCartSummary({
      'taza::blanco': {
        key: 'taza::blanco',
        productId: 'taza',
        nombre: 'Taza Sublimada',
        variantId: 'blanco',
        variantLabel: 'Blanca',
        unitPrice: 10000,
        qty: 10,
        imagen: '/images/taza.webp',
      },
    });
    assert.equal(tier10.discountPct, 15);
    assert.equal(tier10.discountAmount, 15000);
    assert.equal(tier10.finalTotal, 85000);
    assert.equal(tier10.nextTier?.minQty, 30);
    const waUrl = cartModel.buildCartWhatsAppUrl(tier10);
    assert.match(decodeURIComponent(waUrl), /Descuento mayorista \(15% OFF\)/);

    // Bloque 4: Wholesale quote clamp & buzo price sync
    const wholesaleModel = await bundleCjs('src/features/wholesale/model/wholesale.model.ts');
    const buzo = wholesaleModel.WHOLESALE_PRODUCTS.find((p) => p.id === 'buzo');
    assert.equal(buzo?.basePrice, 36500);
    const clampedLow = wholesaleModel.calculateWholesaleQuote('buzo', 2);
    assert.equal(clampedLow.qty, 10);
    const clampedHigh = wholesaleModel.calculateWholesaleQuote('buzo', 999);
    assert.equal(clampedHigh.qty, 500);

    // Bloque 1 & 5: formatShortDateAR
    const formatLib = await bundleCjs('src/shared/lib/format.ts');
    assert.match(formatLib.formatShortDateAR('2026-04-15 14:30:00'), /15/);
    assert.equal(formatLib.formatShortDateAR(''), '—');

    // Bloque 5: PanelShell collapsible slide-out drawer with 4 sections
    let currentState = null;
    const PanelShell = await loadComponentWithAuthState(
      'src/features/panel/view/PanelShell.tsx',
      () => currentState,
    );
    try {
      currentState = {
        hydrated: true,
        verifiedWithServer: true,
        logoutAccount: () => {},
        refreshSessionFromServer: async () => currentState.user,
        user: {
          id: 1,
          name: 'Facundo',
          email: 'facundoesquivel03@gmail.com',
          emailVerificado: true,
          perfil: { id: 1, codigo: 'admin', nombre: 'Administrador' },
          modulos: [
            { id: 1, codigo: 'dashboard', nombre: 'Panel General', descripcion: '', ruta: '/panel', icono: 'layout-dashboard', orden: 1 },
            { id: 3, codigo: 'perfiles', nombre: 'Perfiles', descripcion: '', ruta: '/panel/perfiles', icono: 'shield-check', orden: 3 },
            { id: 4, codigo: 'tablas_maestras', nombre: 'Tablas Maestras', descripcion: '', ruta: '/panel/maestros', icono: 'database', orden: 4 },
            { id: 5, codigo: 'mis_pedidos', nombre: 'Mis Pedidos', descripcion: '', ruta: '/panel/mis-pedidos', icono: 'shopping-bag', orden: 5 },
          ],
        },
      };
      const html = renderToStaticMarkup(
        React.createElement(
          PanelShell,
          { requiredModule: 'dashboard', title: 'Resumen', subtitle: 'Panel' },
          React.createElement('div', null, 'OK'),
        ),
      );
      assert.match(html, /aria-controls="panel-nav-drawer"/);
      assert.match(html, /aria-expanded="false"/);
      assert.match(html, /id="panel-nav-drawer"/);
      assert.match(html, /-translate-x-full/);
      assert.match(html, /Panel General/);
      assert.doesNotMatch(html, /Auditoría/);
      assert.match(html, /Perfiles/);
      assert.match(html, /href="\/panel\/productos"/);
      assert.match(html, />Productos</);
      assert.doesNotMatch(html, /Tablas Maestras/);
      assert.match(html, /Mis Pedidos/);
    } finally {
      delete globalThis.__PF_TEST_AUTH_STATE__;
    }
  });
});
