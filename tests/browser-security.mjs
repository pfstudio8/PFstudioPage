// Runs only on isolated CI data and a loopback HTTPS server. No production requests.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase } from '../server/db.mjs';
import { getEnvConfig } from '../server/env.mjs';
import { createProductionServer } from '../server/start.mjs';
import { generateTotpSecret, totpCodeAt } from '../server/totp.mjs';

const modulePath = process.env.PF_PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('PF_PLAYWRIGHT_MODULE must point to the CI Playwright installation');
const { chromium } = await import(pathToFileURL(modulePath).href);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-browser-'));
let db, upstream, edge, browser, upstreamPort;

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return server.address().port;
}

async function close(server) {
  if (!server?.listening) return;
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

try {
  const keyFile = path.join(tmp, 'key.pem');
  const certFile = path.join(tmp, 'cert.pem');
  execFileSync('openssl', ['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',keyFile,'-out',certFile], {stdio:'ignore'});
  edge = https.createServer({key:fs.readFileSync(keyFile),cert:fs.readFileSync(certFile)}, (req,res) => {
    const proxy = http.request({hostname:'127.0.0.1',port:upstreamPort,path:req.url,method:req.method,headers:{...req.headers,'x-forwarded-proto':'https'}}, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    proxy.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(proxy);
  });
  const edgePort = await listen(edge);
  const origin = 'https://127.0.0.1:' + edgePort;
  const env = {
    NODE_ENV:'production', APP_URL:origin, DATABASE_URL:'', DATABASE_PATH:':memory:',
    SESSION_SECRET:crypto.randomBytes(32).toString('hex'),
    ADMIN_DEFAULT_PASSWORD:crypto.randomBytes(24).toString('hex')+'Aa!',
    ADMIN_TOTP_SECRET:generateTotpSecret(), ADMIN_TOTP_REQUIRED:'true',
    SMTP_HOST:'', SMTP_USER:'', SMTP_PASS:'', TRUST_PROXY:'false',
  };
  const config = getEnvConfig(env);
  db = await createDatabase(':memory:', env);
  upstream = createProductionServer({db,envOverrides:env});
  upstreamPort = await listen(upstream);
  browser = await chromium.launch({headless:true});
  const context = await browser.newContext({ignoreHTTPSErrors:true, viewport:{width:1440,height:1000}});
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const violations = [], errors = [];
  let intentionalInline = false;
  const page = await context.newPage();
  await page.exposeBinding('pfCspViolation', (_source, directive, blocked) => {
    if (intentionalInline && blocked === 'inline' && directive.startsWith('script-src')) return;
    if (directive.startsWith('script-src') || directive === 'connect-src') violations.push({directive,blocked:blocked === 'inline' ? 'inline' : 'resource'});
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      void window.pfCspViolation(event.effectiveDirective,event.blockedURI);
    });
  });
  page.on('pageerror', () => errors.push('Unhandled browser exception'));
  const home = await page.goto(origin + '/');
  assert.equal(home.status(),200);
  assert.match(home.headers()['strict-transport-security'], /max-age=/);
  assert.match(home.headers()['content-security-policy'], /script-src 'self'/);
  assert.doesNotMatch(home.headers()['content-security-policy'].split(';').find(x=>x.trim().startsWith('script-src ')), /unsafe-inline|unsafe-eval/);
  await page.waitForFunction(() => [...document.querySelectorAll('astro-island[client="load"]')].every(i=>!i.hasAttribute('ssr')));
  console.log('PASS production HTML and hydration under CSP');

  const probe = '<img src=x onerror="window.__pfXssProbe=1">';
  await page.goto(origin + '/catalogo?q=' + encodeURIComponent(probe));
  await page.waitForFunction(expected => document.querySelector('#catalog-search')?.value === expected, probe);
  assert.equal(await page.evaluate(()=>Boolean(window.__pfXssProbe)),false);
  assert.equal(await page.locator('img[onerror*="__pfXssProbe"]').count(),0);
  await page.locator('#catalog-search').fill('');
  await page.getByRole('button',{name:'Agregar al carrito',exact:true}).first().click();
  await page.locator('[data-cart-target]').click();
  const drawer = page.getByRole('dialog',{name:'Tu carrito de pedido'});
  await drawer.waitFor({state:'visible'});
  await drawer.getByRole('button',{name:'Pedir por WhatsApp',exact:true}).waitFor({state:'visible'});
  await drawer.getByRole('button',{name:'Cerrar carrito'}).click();
  console.log('PASS escaped catalog input and interactive cart');

  await page.goto(origin + '/panel');
  await page.waitForURL(url=>url.pathname==='/acceso' || url.pathname==='/acceso/');
  await page.goto(origin + '/acceso?next=%2Fpanel');
  const form = page.locator('.access-login form');
  await form.waitFor({state:'visible'});
  await page.locator('#login-email').fill(config.adminSeed.email);
  await page.locator('#login-pass').fill(env.ADMIN_DEFAULT_PASSWORD);
  await form.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  const otp = page.locator('#login-admin-otp');
  await otp.waitFor({state:'visible'});
  const before = await page.evaluate(async()=>await (await fetch('/api/auth/me')).json());
  assert.equal(before.authenticated,false);
  await otp.fill(totpCodeAt(config.adminTotpKey,Math.floor(Date.now()/30000)));
  await form.getByRole('button',{name:'Iniciar sesión',exact:true}).click();
  await page.waitForURL(url=>url.pathname==='/panel'||url.pathname==='/panel/');
  const me = await page.evaluate(async()=>await (await fetch('/api/auth/me')).json());
  assert.equal(me.authenticated,true);
  assert.equal(me.user.perfil.codigo,'admin');
  const cookies = await context.cookies(origin);
  assert.ok(cookies.some(c=>c.httpOnly&&c.secure&&c.sameSite==='Lax'));
  const persisted = await page.evaluate(()=>localStorage.getItem('pfstudio_auth_session_v1'));
  assert.ok(persisted===null||/^active:\d+$/.test(persisted));
  console.log('PASS protected route, MFA, secure session cookie and no cached profile');

  const rejected = await context.request.post(origin+'/api/auth/logout',{headers:{Origin:'https://invalid.example','Sec-Fetch-Site':'cross-site'},data:{}});
  assert.equal(rejected.status(),403);
  const stillAuthenticated = await page.evaluate(async()=>await (await fetch('/api/auth/me')).json());
  assert.equal(stillAuthenticated.authenticated,true);
  const logoutStatus = await page.evaluate(async()=>(await fetch('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest'},body:'{}'})).status);
  assert.equal(logoutStatus,200);
  await page.goto(origin+'/panel');
  await page.waitForURL(url=>url.pathname==='/acceso'||url.pathname==='/acceso/');
  console.log('PASS cross-origin request denied and logout revokes session');

  // Deliberately introduce an inert, synthetic inline script and verify CSP blocks it.
  // Do not treat this expected violation as a legitimate app regression.
  assert.deepEqual(violations,[]);
  intentionalInline = true;
  await page.evaluate(()=>{
    const script=document.createElement('script');
    script.textContent='window.__pfUntrustedInline=1';
    document.head.appendChild(script);
  });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>Boolean(window.__pfUntrustedInline)),false);
  assert.deepEqual(errors,[]);
  console.log('PASS CSP blocks an unapproved inline script; no browser exceptions');
} finally {
  await browser?.close();
  await close(edge);
  await close(upstream);
  await db?.close();
  fs.rmSync(tmp,{recursive:true,force:true});
}
