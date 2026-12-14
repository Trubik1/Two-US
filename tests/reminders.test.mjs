import test from 'node:test';
import assert from 'node:assert/strict';
import { resetState, state } from './_tg_sdk_stub.mjs';
import { runScheduledReminders } from '../tgcloud/lib/reminders.js';

// MSK = UTC+3. Date.UTC(y, m, d, h, min) gives the UTC instant.
const msk = (dayUtc, hourMsk, minute = 0) => Date.UTC(2026, 11, dayUtc, hourMsk - 3, minute, 0);
const iso = (ms) => new Date(ms).toISOString();

const U1 = 1;
const U2 = 2;

function seedPair(overrides = {}) {
  state.pairs.push({
    id: 'pair_1',
    user1_id: U1,
    user2_id: U2,
    invite_code: 'ABC123',
    last_auto_reminder_at: null,
    last_slot_reminder_key: null,
    created_at: iso(Date.UTC(2026, 11, 1)),
    ...overrides,
  });
}
function seedUsers() {
  state.users.push({ id: U1, first_name: 'Аня', notifications_enabled: true, created_at: iso(Date.now()) });
  state.users.push({ id: U2, first_name: 'Боря', notifications_enabled: true, created_at: iso(Date.now()) });
}
function answer(userId, createdAtMs) {
  state.answers.push({ pair_id: 'pair_1', user_id: userId, question_id: 1, created_at: iso(createdAtMs) });
}

test('17:00 MSK slot: nobody answered -> both partners get the question-of-the-day reminder', async () => {
  resetState();
  seedUsers();
  seedPair();
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.moscowHour, 17);
  assert.equal(res.slotReminders, 2);
  assert.equal(res.partnerNudges, 0);
  assert.equal(res.streakWarnings, 0);
  assert.equal(state.sent.length, 2);
  assert.deepEqual(state.sent.map((m) => m.chat_id).sort(), [U1, U2]);
  assert.ok(state.sent[0].text.includes('Вопрос дня ждёт вас'));
  assert.equal(state.updates.length, 1);
  assert.deepEqual(state.updates[0].values, { last_slot_reminder_key: '2026-12-14:17' });
});

test('17:00 boundary: 16:59 MSK is not a slot', async () => {
  resetState();
  seedUsers();
  seedPair();
  const res = await runScheduledReminders(msk(14, 16, 59));
  assert.equal(res.moscowHour, 16);
  assert.equal(res.slotReminders, 0);
  assert.equal(state.sent.length, 0);
});

test('17:00 boundary: 17:59 MSK is still the same 17:00 slot', async () => {
  resetState();
  seedUsers();
  seedPair();
  const res = await runScheduledReminders(msk(14, 17, 59));
  assert.equal(res.slotReminders, 2);
  assert.deepEqual(state.updates[0].values, { last_slot_reminder_key: '2026-12-14:17' });
});

test('other reminder slots (13:00 and 19:00) fire, non-slot hours (12:00, 20:00, 22:00) do not', async () => {
  for (const [hour, expected] of [[13, 2], [19, 2], [12, 0], [20, 0], [22, 0]]) {
    resetState();
    seedUsers();
    seedPair();
    const res = await runScheduledReminders(msk(14, hour));
    assert.equal(res.slotReminders, expected, `hour ${hour}`);
    assert.equal(state.sent.length, expected, `hour ${hour}`);
  }
});

test('slot reminder is idempotent: same slot key already persisted -> no resend', async () => {
  resetState();
  seedUsers();
  seedPair({ last_slot_reminder_key: '2026-12-14:17' });
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 0);
  assert.equal(state.sent.length, 0);
  assert.equal(state.updates.length, 0);
});

test('a slot key from a previous day does not block today\'s slot', async () => {
  resetState();
  seedUsers();
  seedPair({ last_slot_reminder_key: '2026-12-13:17' });
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 2);
});

test('notifications disabled and uid 1001 are skipped, but the slot is still recorded', async () => {
  resetState();
  state.users.push({ id: U1, first_name: 'Аня', notifications_enabled: false, created_at: iso(Date.now()) });
  state.users.push({ id: U2, first_name: 'Боря', notifications_enabled: true, created_at: iso(Date.now()) });
  seedPair({ user1_id: 1001 });
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 1); // only U2
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].chat_id, U2);
  assert.equal(state.updates.length, 1);
});

test('notifications_enabled = 0 is treated as disabled', async () => {
  resetState();
  state.users.push({ id: U1, first_name: 'Аня', notifications_enabled: 0, created_at: iso(Date.now()) });
  state.users.push({ id: U2, first_name: 'Боря', notifications_enabled: 1, created_at: iso(Date.now()) });
  seedPair();
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 1);
  assert.equal(state.sent[0].chat_id, U2);
});

test('pair without partner (user2_id null) is skipped entirely', async () => {
  resetState();
  seedUsers();
  seedPair({ user2_id: null });
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 0);
  assert.equal(res.partnerNudges, 0);
  assert.equal(state.sent.length, 0);
  assert.equal(state.updates.length, 0);
});

test('partner nudge: one answered >= 2h ago -> the other is nudged once and the timestamp is stored', async () => {
  resetState();
  seedUsers();
  seedPair();
  answer(U1, msk(14, 12)); // 5h before 17:00
  const now = msk(14, 17);
  const res = await runScheduledReminders(now);
  assert.equal(res.partnerNudges, 1);
  assert.equal(res.slotReminders, 0); // somebody already answered -> no slot blast
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].chat_id, U2);
  assert.ok(state.sent[0].text.includes('Аня'));
  assert.deepEqual(state.updates[0].values, { last_auto_reminder_at: iso(now) });
});

test('partner nudge boundary: exactly 2h elapsed fires, 1h59m59s does not', async () => {
  const now = msk(14, 17);
  resetState();
  seedUsers();
  seedPair();
  answer(U1, now - 2 * 60 * 60 * 1000);
  assert.equal((await runScheduledReminders(now)).partnerNudges, 1);

  resetState();
  seedUsers();
  seedPair();
  answer(U1, now - (2 * 60 * 60 * 1000) + 1000);
  assert.equal((await runScheduledReminders(now)).partnerNudges, 0);
  assert.equal(state.sent.length, 0);
});

test('partner nudge respects the 110-minute cooldown', async () => {
  const now = msk(14, 17);
  resetState();
  seedUsers();
  seedPair({ last_auto_reminder_at: iso(now - 109 * 60 * 1000) });
  answer(U1, msk(14, 10));
  assert.equal((await runScheduledReminders(now)).partnerNudges, 0);

  resetState();
  seedUsers();
  seedPair({ last_auto_reminder_at: iso(now - 111 * 60 * 1000) });
  answer(U1, msk(14, 10));
  assert.equal((await runScheduledReminders(now)).partnerNudges, 1);
});

test('partner nudge is limited to 09:00-22:59 MSK', async () => {
  const early = msk(14, 8);
  resetState();
  seedUsers();
  seedPair();
  answer(U1, msk(14, 3));
  assert.equal((await runScheduledReminders(early)).partnerNudges, 0);

  const late = msk(14, 23); // 23:00 falls outside Rule A window
  resetState();
  seedUsers();
  seedPair();
  answer(U1, msk(14, 18));
  assert.equal((await runScheduledReminders(late)).partnerNudges, 0);
});

test('no nudge once both partners answered', async () => {
  resetState();
  seedUsers();
  seedPair();
  answer(U1, msk(14, 10));
  answer(U2, msk(14, 11));
  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.partnerNudges, 0);
  assert.equal(res.slotReminders, 0);
  assert.equal(state.sent.length, 0);
});

test('23:00 MSK streak warning goes to both partners when the streak is at risk', async () => {
  resetState();
  seedUsers();
  // Both answered yesterday -> streak 1; nobody answered today yet
  answer(U1, msk(13, 12));
  answer(U2, msk(13, 13));
  seedPair();
  const res = await runScheduledReminders(msk(14, 23));
  assert.equal(res.moscowHour, 23);
  assert.equal(res.streakWarnings, 2);
  assert.equal(state.sent.length, 2);
  assert.ok(state.sent[0].text.includes('серию 1 дн.'));
  assert.deepEqual(state.updates[0].values, { last_slot_reminder_key: '2026-12-14:23' });
});

test('23:00 MSK streak warning only nags the partner who has not answered', async () => {
  resetState();
  seedUsers();
  answer(U1, msk(13, 12));
  answer(U2, msk(13, 13));
  answer(U1, msk(14, 20)); // partner 1 already answered today
  seedPair();
  const res = await runScheduledReminders(msk(14, 23));
  assert.equal(res.streakWarnings, 1);
  assert.equal(state.sent.length, 1);
  assert.equal(state.sent[0].chat_id, U2);
});

test('23:00 MSK sends no streak warning when there is no streak to protect', async () => {
  resetState();
  seedUsers();
  seedPair();
  const res = await runScheduledReminders(msk(14, 23));
  assert.equal(res.streakWarnings, 0);
  assert.equal(state.sent.length, 0);
  assert.equal(state.updates.length, 0);
});

test('23:00 streak warning is idempotent for the same slot key', async () => {
  resetState();
  seedUsers();
  answer(U1, msk(13, 12));
  answer(U2, msk(13, 13));
  seedPair({ last_slot_reminder_key: '2026-12-14:23' });
  const res = await runScheduledReminders(msk(14, 23));
  assert.equal(res.streakWarnings, 0);
  assert.equal(state.sent.length, 0);
});

test('day boundary: 23:30 MSK and 00:30 MSK are handled as different MSK days', async () => {
  // 2026-12-14T20:30:00Z = 23:30 MSK on the 14th
  resetState();
  seedUsers();
  seedPair();
  assert.equal((await runScheduledReminders(Date.UTC(2026, 11, 14, 20, 30))).moscowHour, 23);

  // 2026-12-14T21:30:00Z = 00:30 MSK on the 15th -> no slot, but a slot key for the 15th is not written
  resetState();
  seedUsers();
  seedPair({ last_slot_reminder_key: '2026-12-14:23' });
  const res = await runScheduledReminders(Date.UTC(2026, 11, 14, 21, 30));
  assert.equal(res.moscowHour, 0);
  assert.equal(res.slotReminders, 0);
  assert.equal(res.streakWarnings, 0);
  assert.equal(state.sent.length, 0);
});

test('multiple pairs are handled independently in one run', async () => {
  resetState();
  state.users.push(
    { id: U1, first_name: 'Аня', notifications_enabled: true, created_at: iso(Date.now()) },
    { id: U2, first_name: 'Боря', notifications_enabled: true, created_at: iso(Date.now()) },
    { id: 3, first_name: 'Вера', notifications_enabled: true, created_at: iso(Date.now()) },
    { id: 4, first_name: 'Гоша', notifications_enabled: true, created_at: iso(Date.now()) },
  );
  seedPair();
  state.pairs.push({
    id: 'pair_2', user1_id: 3, user2_id: 4, invite_code: 'XYZ789',
    last_auto_reminder_at: null, last_slot_reminder_key: null, created_at: iso(Date.UTC(2026, 11, 1)),
  });
  state.answers.push({ pair_id: 'pair_2', user_id: 3, question_id: 1, created_at: iso(msk(14, 10)) });

  const res = await runScheduledReminders(msk(14, 17));
  assert.equal(res.slotReminders, 2); // pair_1: both
  assert.equal(res.partnerNudges, 1); // pair_2: nudge user 4
  assert.equal(state.sent.length, 3);
});

test('return shape always reports ok + moscowHour', async () => {
  resetState();
  const res = await runScheduledReminders(msk(14, 10));
  assert.deepEqual(res, { ok: true, moscowHour: 10, partnerNudges: 0, slotReminders: 0, streakWarnings: 0 });
});
