import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleOAuthOptions, consumeOAuthCallback, signInWithGoogle, GOOGLE_NOT_CONFIGURED } from '../cloud/oauth.js';

test('Google uses the same app path and only asks for account identity', () => {
  const options = googleOAuthOptions('https://marconifabian.github.io/pcp-pro/?redirect_to=https://example.invalid/#private');
  assert.equal(options.provider, 'google');
  assert.equal(options.options.redirectTo, 'https://marconifabian.github.io/pcp-pro/');
  assert.equal(options.options.scopes, 'openid email profile');
  assert.deepEqual(options.options.queryParams, { prompt: 'select_account' });
  assert.equal(googleOAuthOptions('https://pcp-pro.example.vercel.app/').options.redirectTo, 'https://pcp-pro.example.vercel.app/');
  assert.throws(() => googleOAuthOptions('file:///C:/app/index.html'), /link publicado/);
  assert.throws(() => googleOAuthOptions('http://example.invalid/'), /link publicado/);
});

test('OAuth callback removes the consumed code from the URL without discarding other app parameters', () => {
  let url;
  const result = consumeOAuthCallback('https://app.example/?code=single-use&view=planning', value => { url = value; });
  assert.equal(result.code, 'single-use');
  assert.equal(url, 'https://app.example/?view=planning');
});

test('Google denial is handled without attempting to create a session', () => {
  let url;
  const result = consumeOAuthCallback('https://app.example/#error=access_denied&error_description=Cancelled', value => { url = value; });
  assert.equal(result.error, 'access_denied'); assert.equal(result.code, null);
  assert.equal(url, 'https://app.example/');
  assert.deepEqual(consumeOAuthCallback('https://app.example/#planning', () => assert.fail()), { handled: false });
});

test('disabled Google provider gives an honest message and does not navigate', async () => {
  const client = { auth: { signInWithOAuth: () => assert.fail('must not navigate') } };
  await assert.rejects(signInWithGoogle({ client, href: 'https://app.example/', flush: () => assert.fail(), getSettings: async () => ({ external: { google: false } }) }), { message: GOOGLE_NOT_CONFIGURED });
});

test('local writes finish before redirecting to the Google chooser', async () => {
  const order = [];
  const client = { auth: { signInWithOAuth: async options => { order.push('redirect'); assert.equal(options.provider, 'google'); return { error: null }; } } };
  await signInWithGoogle({ client, href: 'https://app.example/', flush: async () => { order.push('flush'); }, getSettings: async () => ({ external: { google: true } }) });
  assert.deepEqual(order, ['flush', 'redirect']);
});

test('failed local persistence prevents leaving the app', async () => {
  const client = { auth: { signInWithOAuth: () => assert.fail('must not navigate') } };
  await assert.rejects(signInWithGoogle({ client, href: 'https://app.example/', flush: async () => { throw new Error('Save failed'); }, getSettings: async () => ({ external: { google: true } }) }), /Save failed/);
});
