import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/db.mjs';
import { getEnvConfig } from '../server/env.mjs';
import { loginUser, getSessionByCookie } from '../server/services/auth.service.mjs';
import { decodeTotpSecret, generateTotpSecret, totpCodeAt, verifyTotpStep } from '../server/totp.mjs';

test('RFC 6238: interoperabilidad, formato y ventana temporal', () => {
  const vector = Buffer.from('12345678901234567890');
  assert.equal(totpCodeAt(vector, 1), '287082');
  assert.equal(verifyTotpStep(vector, '287082', 59000), 1);
  assert.equal(verifyTotpStep(vector, '287082', 300000), null);
  assert.equal(verifyTotpStep(vector, 287082, 59000), null);
  assert.equal(decodeTotpSecret(generateTotpSecret()).length, 20);
  assert.throws(() => decodeTotpSecret('invalid'));
  assert.throws(() => getEnvConfig({ NODE_ENV: 'test', ADMIN_TOTP_REQUIRED: 'true', ADMIN_TOTP_SECRET: '' }));
});

test('MFA admin: requisito, sesión previa inválida y consumo atómico de código', async () => {
  const overrides = { NODE_ENV: 'test', ADMIN_TOTP_REQUIRED: 'false', ADMIN_TOTP_SECRET: '' };
  const plain = getEnvConfig(overrides);
  const config = getEnvConfig({ ...overrides, ADMIN_TOTP_REQUIRED: 'true', ADMIN_TOTP_SECRET: generateTotpSecret() });
  const db = await createDatabase(':memory:', overrides);
  try {
    const credentials = { email: plain.adminSeed.email, password: plain.adminSeed.password };
    const previous = await loginUser(db, plain, credentials);
    assert.equal(await getSessionByCookie(db, config, previous.signedCookie), null);
    await assert.rejects(loginUser(db, config, credentials), { code: 'MFA_REQUIRED' });
    await assert.rejects(loginUser(db, config, { ...credentials, adminOtp: 'invalid' }), { code: 'MFA_INVALID' });
    const step = Math.floor(Date.now() / 30000);
    const adminOtp = totpCodeAt(config.adminTotpKey, step);
    const results = await Promise.allSettled([
      loginUser(db, config, { ...credentials, adminOtp }),
      loginUser(db, config, { ...credentials, adminOtp }),
    ]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    const success = results.find(r => r.status === 'fulfilled').value;
    assert.ok(await getSessionByCookie(db, config, success.signedCookie));
    assert.equal(await getSessionByCookie(db, plain, success.signedCookie), null);
    await assert.rejects(loginUser(db, config, { ...credentials, adminOtp }), { code: 'MFA_INVALID' });
  } finally { await db.close(); }
});
