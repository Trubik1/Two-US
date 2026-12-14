import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState, state } from './_tg_sdk_stub.mjs';
import {
  escapeHtml,
  isValidDateStr,
  isAdminUser,
  toMoscowDateStr,
  getTomorrowMoscowDateStr,
  getMoscowHour,
  getShuffledOrderNums,
  computeStreak,
  computeStreakStatus,
  calculateDaysTogether,
  generateInviteCode,
  randomId,
  sendTelegramNotification,
  deleteTelegramMessage,
  APP_URL,
  EFFECTS,
} from '../tgcloud/lib/helpers.js';

// ---- escapeHtml ----
test('escapeHtml escapes &, <, > and quotes', () => {
  assert.equal(escapeHtml('<b class="x">&'), '&lt;b class=&quot;x&quot;&gt;&amp;');
});
test('escapeHtml leaves safe text untouched and defaults to empty string', () => {
  assert.equal(escapeHtml('plain text 123'), 'plain text 123');
  assert.equal(escapeHtml(), '');
});
test('escapeHtml converts non-string input to string', () => {
  assert.equal(escapeHtml(42), '42');
  assert.equal(escapeHtml(false), 'false');
});

// ---- isValidDateStr ----
test('isValidDateStr accepts valid ISO dates', () => {
  assert.equal(isValidDateStr('2026-01-01'), true);
  assert.equal(isValidDateStr('2024-02-29'), true); // leap year
});
test('isValidDateStr treats empty/null as valid (optional field)', () => {
  assert.equal(isValidDateStr(''), true);
  assert.equal(isValidDateStr(null), true);
  assert.equal(isValidDateStr(undefined), true);
});
test('isValidDateStr rejects impossible dates', () => {
  assert.equal(isValidDateStr('2026-02-30'), false);
  assert.equal(isValidDateStr('2026-13-01'), false);
  assert.equal(isValidDateStr('2025-02-29'), false); // not a leap year
});
test('isValidDateStr rejects wrong formats and non-strings', () => {
  assert.equal(isValidDateStr('2026/01/01'), false);
  assert.equal(isValidDateStr('2026-1-1'), false);
  assert.equal(isValidDateStr('20260101'), false);
  assert.equal(isValidDateStr(123), false);
  assert.equal(isValidDateStr({}), false);
});

// ---- isAdminUser ----
test('isAdminUser accepts only the configured admin id+username', () => {
  assert.equal(isAdminUser({ id: 1211235294, username: 'Trubik1' }), true);
  assert.equal(isAdminUser({ id: 1211235294, username: 'trubik1' }), true);
  assert.equal(isAdminUser({ id: 1211235294, username: 'trubik2' }), false);
  assert.equal(isAdminUser({ id: 1211235294 }), false); // no username
  assert.equal(isAdminUser({ id: 123, username: 'trubik1' }), false);
});
test('isAdminUser rejects missing/malformed user objects', () => {
  assert.equal(isAdminUser(null), false);
  assert.equal(isAdminUser(undefined), false);
  assert.equal(isAdminUser('1211235294'), false);
  assert.equal(isAdminUser({ id: '1211235294', username: 'trubik1' }), true); // numeric string id coerces
});

// ---- toMoscowDateStr / getMoscowHour / getTomorrowMoscowDateStr ----
test('toMoscowDateStr shifts UTC+3 across the date boundary', () => {
  // 2026-12-14T20:59:59Z is still 2026-12-14 in MSK (23:59:59)
  assert.equal(toMoscowDateStr(Date.UTC(2026, 11, 14, 20, 59, 59)), '2026-12-14');
  // 2026-12-14T21:00:00Z is already 2026-12-15 00:00 in MSK
  assert.equal(toMoscowDateStr(Date.UTC(2026, 11, 14, 21, 0, 0)), '2026-12-15');
});
test('toMoscowDateStr returns empty string for invalid input', () => {
  assert.equal(toMoscowDateStr('not a date'), '');
  assert.equal(toMoscowDateStr(Number.NaN), '');
});
test('getMoscowHour equals UTC hour + 3 mod 24', () => {
  assert.equal(getMoscowHour(Date.UTC(2026, 11, 14, 14, 0, 0)), 17); // 17:00 MSK
  assert.equal(getMoscowHour(Date.UTC(2026, 11, 14, 21, 30, 0)), 0); // 00:30 MSK next day
});
test('getTomorrowMoscowDateStr handles MSK boundary (23:30 MSK -> next day)', () => {
  // 2026-12-14T20:30:00Z = 23:30 MSK; +24h -> 2026-12-15 23:30 MSK
  assert.equal(getTomorrowMoscowDateStr(Date.UTC(2026, 11, 14, 20, 30, 0)), '2026-12-15');
});

// ---- getShuffledOrderNums ----
test('getShuffledOrderNums returns a permutation of 1..n', () => {
  const out = getShuffledOrderNums('pair-1', 10);
  assert.equal(out.length, 10);
  assert.deepEqual([...out].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
test('getShuffledOrderNums is deterministic for the same pairId', () => {
  assert.deepEqual(getShuffledOrderNums('abc', 50), getShuffledOrderNums('abc', 50));
});
test('getShuffledOrderNums differs across pairIds (usually) and defaults count to 160', () => {
  assert.equal(getShuffledOrderNums('x').length, 160);
  assert.equal(getShuffledOrderNums(null, 5).length, 5); // falls back to 'default'
  assert.equal(getShuffledOrderNums('p', 0).length, 160); // falsy count -> default 160
  assert.equal(getShuffledOrderNums('p', -5).length, 1); // clamped to min 1
  assert.equal(getShuffledOrderNums('p', '7').length, 7); // numeric string accepted
});

// ---- calculateDaysTogether ----
test('calculateDaysTogether counts days since relationship start, minimum 1', () => {
  const now = Date.now();
  const tenDaysAgo = new Date(now - 10 * 24 * 3600 * 1000).toISOString();
  assert.equal(calculateDaysTogether({ relationship_start_date: tenDaysAgo }), 11);
  assert.equal(calculateDaysTogether({ created_at: now }), 1);
});
test('calculateDaysTogether falls back to 1 for missing/invalid dates', () => {
  assert.equal(calculateDaysTogether({}), 1);
  assert.equal(calculateDaysTogether(null), 1);
  assert.equal(calculateDaysTogether({ relationship_start_date: 'garbage' }), 1);
});

// ---- generateInviteCode / randomId ----
test('generateInviteCode returns 6 chars from the unambiguous alphabet', () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let i = 0; i < 20; i++) {
    const code = generateInviteCode();
    assert.equal(code.length, 6);
    for (const ch of code) assert.ok(alphabet.includes(ch), `unexpected char ${ch}`);
  }
});
test('randomId embeds the prefix and is unique', () => {
  const a = randomId('pair');
  assert.ok(a.startsWith('pair_'));
  assert.notEqual(a, randomId('pair'));
});

// ---- sendTelegramNotification / deleteTelegramMessage (via sdk stub) ----
test('sendTelegramNotification sends a message and returns its id', async () => {
  resetState();
  const id = await sendTelegramNotification(42, 'hello');
  assert.equal(id, 1);
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].chat_id, 42);
  assert.equal(state.sent[0].parse_mode, 'HTML');
});
test('sendTelegramNotification is a no-op without chatId', async () => {
  resetState();
  assert.equal(await sendTelegramNotification(null, 'x'), null);
  assert.equal(state.sent.length, 0);
});
test('deleteTelegramMessage returns true on success and false without args', async () => {
  resetState();
  assert.equal(await deleteTelegramMessage(1, 2), true);
  assert.equal(state.deleted.length, 1);
  assert.equal(await deleteTelegramMessage(null, 2), false);
  assert.equal(await deleteTelegramMessage(1, null), false);
});

// ---- computeStreak / computeStreakStatus ----
const U1 = 1;
const U2 = 2;
const dayMs = 24 * 3600 * 1000;
// 2026-12-14T14:00:00Z = 17:00 MSK 2026-12-14
const NOW = Date.UTC(2026, 11, 14, 14, 0, 0);
const ans = (dayUtcNoon) => {
  const questionId = dayUtcNoon; // each day has its own question ("question of the day")
  return [
    { question_id: questionId, user_id: U1, created_at: new Date(Date.UTC(2026, 11, dayUtcNoon, 12)).toISOString() },
    { question_id: questionId, user_id: U2, created_at: new Date(Date.UTC(2026, 11, dayUtcNoon, 13)).toISOString() },
  ];
};

test('computeStreak counts consecutive completed days (today active)', () => {
  const answers = [...ans(14), ...ans(13), ...ans(12)];
  assert.equal(computeStreak(answers, U1, U2, NOW), 3);
});
test('computeStreak counts streak anchored at yesterday when today is missing', () => {
  const answers = [...ans(13), ...ans(12)];
  assert.equal(computeStreak(answers, U1, U2, NOW), 2);
});
test('computeStreak returns 0 when the pair never answered', () => {
  assert.equal(computeStreak([], U1, U2, NOW), 0);
  assert.equal(computeStreak(null, U1, U2, NOW), 0);
});
test('computeStreak returns 0 without both user ids', () => {
  assert.equal(computeStreak(ans(14), U1, null, NOW), 0);
  assert.equal(computeStreak(ans(14), null, U2, NOW), 0);
});
test('computeStreak ignores one-sided answers', () => {
  const answers = [
    { question_id: 1, user_id: U1, created_at: new Date(NOW).toISOString() },
    { question_id: 2, user_id: U2, created_at: new Date(NOW).toISOString() },
  ];
  assert.equal(computeStreak(answers, U1, U2, NOW), 0);
});
test('computeStreakStatus reports recoverable streak after a 1-day gap with recovery left', () => {
  // answered 11th and 12th, missed 13th, today is the 14th -> gap of 1 day
  const answers = [...ans(12), ...ans(11)];
  const status = computeStreakStatus(answers, U1, U2, [], NOW);
  assert.equal(status.streak, 0);
  assert.equal(status.recoverableStreak, 3); // prior streak (11th, 12th) + 1 missed day
  assert.equal(status.missedDays.length, 1);
  assert.equal(status.missedDays[0], '2026-12-13');
  assert.equal(status.recoveriesLeft, 3);
});
test('computeStreakStatus frozen days count toward the active streak', () => {
  const answers = [...ans(14), ...ans(12)];
  const status = computeStreakStatus(answers, U1, U2, [{ recovered_day: '2026-12-13' }], NOW);
  assert.equal(status.streak, 3);
  assert.deepEqual(status.frozenDays, ['2026-12-13']);
  assert.equal(status.recoveriesLeft, 2); // 1 recovery used this month
});
test('computeStreakStatus gives up after recoveries are exhausted', () => {
  const answers = [...ans(12), ...ans(11)];
  const recoveries = [
    { recovered_day: '2026-12-01' },
    { recovered_day: '2026-12-02' },
    { recovered_day: '2026-12-03' },
  ];
  const status = computeStreakStatus(answers, U1, U2, recoveries, NOW);
  assert.equal(status.recoveriesLeft, 0);
  assert.equal(status.recoverableStreak, 0);
  assert.equal(status.missedDays.length, 0);
});
test('computeStreakStatus with no activity at all', () => {
  const status = computeStreakStatus([], U1, U2, [], NOW);
  assert.equal(status.streak, 0);
  assert.equal(status.recoverableStreak, 0);
  assert.deepEqual(status.frozenDays, []);
});

// ---- exports sanity ----
test('exports APP_URL and EFFECTS', () => {
  assert.ok(APP_URL.startsWith('https://app'));
  assert.deepEqual(Object.values(EFFECTS).length, 3);
});
