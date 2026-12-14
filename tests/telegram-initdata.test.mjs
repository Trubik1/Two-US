import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// server/config.ts calls dotenv.config(), which does not overwrite variables that
// are already set, so these win over anything in .env. NODE_ENV=production makes
// the HMAC branch the only accepted one (no dev bypass, no `mock_` payloads).
const BOT_TOKEN = 'test_bot_token_123456:AAF-not-a-real-token';
process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
process.env.NODE_ENV = 'production';

const { validateTelegramInitData } = await import('../server/telegram.ts');

// Same algorithm as Telegram: secret = HMAC_SHA256("WebAppData", botToken),
// hash = HMAC_SHA256(secret, sortedDataCheckString).
function sign(params, token = BOT_TOKEN) {
  const dataCheckString = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  return crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
}

function makeInitData(overrides = {}, { token, hash } = {}) {
  const params = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: 'AAH-test-query-id',
    user: JSON.stringify({ id: 1211235294, first_name: 'Артём', username: 'Trubik1', language_code: 'ru' }),
    ...overrides,
  };
  params.hash = hash ?? sign(params, token);
  return new URLSearchParams(params).toString();
}

test('valid payload with a correct HMAC is accepted and returns the user', () => {
  const res = validateTelegramInitData(makeInitData());
  assert.equal(res.isValid, true);
  assert.equal(res.user.id, 1211235294);
  assert.equal(res.user.first_name, 'Артём');
  assert.equal(res.user.username, 'Trubik1');
});

test('missing or empty initData is rejected', () => {
  assert.deepEqual(validateTelegramInitData(''), { isValid: false });
  assert.deepEqual(validateTelegramInitData(undefined), { isValid: false });
  assert.deepEqual(validateTelegramInitData(null), { isValid: false });
});

test('payload without hash is rejected', () => {
  const params = { auth_date: '1700000000', user: JSON.stringify({ id: 5, first_name: 'X' }) };
  assert.equal(validateTelegramInitData(new URLSearchParams(params).toString()).isValid, false);
});

test('tampered hash is rejected', () => {
  const good = makeInitData();
  const tampered = good.replace(/hash=[0-9a-f]+$/, 'hash=' + 'f'.repeat(64));
  assert.equal(validateTelegramInitData(tampered).isValid, false);
});

test('uppercase hash is rejected (comparison is exact)', () => {
  const authDate = String(Math.floor(Date.now() / 1000));
  const hash = sign({
    auth_date: authDate,
    user: JSON.stringify({ id: 5, first_name: 'X' }),
  }).toUpperCase();
  const initData = makeInitData({ auth_date: authDate, user: JSON.stringify({ id: 5, first_name: 'X' }) }, { hash });
  assert.equal(validateTelegramInitData(initData).isValid, false);
});

test('payload signed with a different bot token is rejected', () => {
  const initData = makeInitData({}, { token: 'someone_elses_token:XYZ' });
  assert.equal(validateTelegramInitData(initData).isValid, false);
});

test('tampering with a signed field (user id) invalidates the hash', () => {
  const valid = makeInitData();
  const params = new URLSearchParams(valid);
  params.set('user', JSON.stringify({ id: 999, first_name: 'Артём', username: 'Trubik1', language_code: 'ru' }));
  assert.equal(validateTelegramInitData(params.toString()).isValid, false);
});

test('adding an unsigned parameter invalidates the hash', () => {
  const params = new URLSearchParams(makeInitData());
  params.set('auth_date', String(Math.floor(Date.now() / 1000) + 3600));
  assert.equal(validateTelegramInitData(params.toString()).isValid, false);
});

test('correctly signed payload without a user field is valid but has no user', () => {
  const params = { auth_date: String(Math.floor(Date.now() / 1000)), query_id: 'AAH-1' };
  params.hash = sign(params);
  const res = validateTelegramInitData(new URLSearchParams(params).toString());
  assert.equal(res.isValid, true);
  assert.equal(res.user, undefined);
});

test('valid signature but malformed user JSON is rejected (throws inside the try)', () => {
  const params = { auth_date: String(Math.floor(Date.now() / 1000)), user: '{not json' };
  params.hash = sign(params);
  assert.equal(validateTelegramInitData(new URLSearchParams(params).toString()).isValid, false);
});

test('expired auth_date (> 24h) is rejected even when signature is valid', () => {
  const oldAuthDate = String(Math.floor((Date.now() - 30 * 24 * 3600 * 1000) / 1000));
  const res = validateTelegramInitData(makeInitData({ auth_date: oldAuthDate }));
  assert.equal(res.isValid, false);
});

test('`mock_` payloads are rejected in production', () => {
  assert.equal(validateTelegramInitData('mock___1001___Артём___Trubik1').isValid, false);
});

test('arbitrary non-signed strings are rejected', () => {
  for (const bad of ['hello', 'auth_date=1&user=%7B%7D', 'hash=deadbeef']) {
    assert.equal(validateTelegramInitData(bad).isValid, false, `input: ${bad}`);
  }
});

test('parameter order in the init data does not matter (params are sorted)', () => {
  const params = {
    query_id: 'AAH-order',
    user: JSON.stringify({ id: 7, first_name: 'Сортировка' }),
    auth_date: String(Math.floor(Date.now() / 1000)),
  };
  params.hash = sign(params);
  const reversed = Object.fromEntries(Object.entries(params).reverse());
  const res = validateTelegramInitData(new URLSearchParams(reversed).toString());
  assert.equal(res.isValid, true);
  assert.equal(res.user.id, 7);
});
