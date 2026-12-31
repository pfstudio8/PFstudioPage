import assert from 'node:assert/strict';
import { test } from 'node:test';
import crypto from 'node:crypto';
import { getSharedDatabase } from '../server/db.mjs';
import { createProductionServer } from '../server/start.mjs';
import { SOLE_ADMIN_EMAIL } from '../server/env.mjs';
import { createPostgresRateLimiter } from '../server/rate-limit.mjs';

const connection = process.env.PF_TEST_POSTGRES_URL;
test('PostgreSQL: authorization, bound SQL, token replay and pending orders', { skip: !connection }, async () => {
  const url = new URL(connection);
  assert.equal(url.protocol, 'postgresql:');
  assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
  assert.equal(url.pathname, '/pfstudio_security_test');
  const password = 'TestOnlyAdminPassword1!';
  const env = { NODE_ENV:'test', APP_URL:'http://localhost:4321', DATABASE_URL:connection,
    DATABASE_SSL:'false', SESSION_SECRET:crypto.randomBytes(32).toString('hex'),
    ADMIN_DEFAULT_PASSWORD:password, ALLOW_DEV_EMAIL_PREVIEW:'true',
    DISABLE_RATE_LIMIT:'true', SMTP_HOST:'', SMTP_USER:'', SMTP_PASS:'' };
  const db = await getSharedDatabase(env);
  assert.equal(db.engine, 'postgresql');
  const firstLimiter = createPostgresRateLimiter();
  const secondLimiter = createPostgresRateLimiter();
  const bucket = crypto.randomBytes(32).toString('hex');
  const limits = {max:2, windowMs:60000};
  await Promise.all([firstLimiter.consume(db,bucket,limits),secondLimiter.consume(db,bucket,limits)]);
  await assert.rejects(()=>firstLimiter.consume(db,bucket,limits),{status:429});
  const server = createProductionServer({db, envOverrides:env});
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    async function api(path, method='GET', json, cookie='') {
      const r = await fetch(origin+path, {method, headers:{'Content-Type':'application/json', ...(cookie ? {Cookie:cookie} : {})}, ...(json === undefined ? {} : {body:JSON.stringify(json)})});
      return {status:r.status, data:await r.json(), cookie:(r.headers.get('set-cookie')||'').split(';')[0]};
    }
    const admin = await api('/api/auth/login','POST',{email:SOLE_ADMIN_EMAIL,password});
    assert.equal(admin.status,200);
    const search = await api('/api/users?search='+encodeURIComponent("' OR 1=1 --"),'GET',undefined,admin.cookie);
    assert.equal(search.status,200);
    assert.deepEqual(search.data.users,[]);
    const email = 'ci-'+crypto.randomUUID()+'@example.test';
    const reg = await api('/api/auth/register','POST',{name:'Test PostgreSQL',email,password:'ClientPassword1!',confirmPassword:'ClientPassword1!'});
    assert.equal(reg.status,201);
    const code=reg.data.emailDelivery.previewCode;
    const results=await Promise.all([api('/api/auth/verify-email','POST',{email,code}),api('/api/auth/verify-email','POST',{email,code})]);
    assert.equal(results.filter(r=>r.status===200).length,1);
    const client=results.find(r=>r.status===200);
    assert.ok(client.cookie);
    assert.equal((await api('/api/users','GET',undefined,client.cookie)).status,403);
    const catalog=await api('/api/catalog');
    const product=catalog.data.products.find(p=>p.variantes.some(v=>v.stock>0));
    const variant=product.variantes.find(v=>v.stock>0);
    const payload={requestKey:crypto.randomUUID(),items:[{varianteId:variant.id,cantidad:1}]};
    assert.equal((await api('/api/transactions','POST',payload,client.cookie)).status,403);
    const [a,b]=await Promise.all([api('/api/transactions/whatsapp','POST',payload,client.cookie),api('/api/transactions/whatsapp','POST',payload,client.cookie)]);
    assert.equal(a.status,201);assert.equal(b.status,201);
    assert.equal(a.data.transaction.id,b.data.transaction.id);
    assert.equal(a.data.transaction.stockConfirmado,false);
    const stock=await db.get('SELECT stock FROM producto_variantes WHERE id = ?',[variant.id]);
    assert.equal(Number(stock.stock),variant.stock);
    const mine=await api('/api/transactions?scope=all','GET',undefined,client.cookie);
    assert.ok(mine.data.transactions.every(t=>t.usuarioId===client.data.user.id));
    const confirm=await api('/api/transactions/'+a.data.transaction.id+'/confirm','POST',undefined,admin.cookie);
    assert.equal(confirm.status,200);
    assert.equal(confirm.data.transaction.stockConfirmado,true);
    const after=await db.get('SELECT stock FROM producto_variantes WHERE id = ?',[variant.id]);
    assert.equal(Number(after.stock),variant.stock-1);
  } finally {
    if (server.listening) await new Promise(resolve=>server.close(resolve));
    await db.close();
  }
});
