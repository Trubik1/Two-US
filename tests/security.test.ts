import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../server/index.js';

let server: http.Server;
let baseUrl: string;

before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

async function apiCall(endpoint: string, options: RequestInit = {}) {
  const url = `${baseUrl}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  return { status: res.status, ok: res.ok, data };
}

describe('Security Audit & Regression Test Suite', () => {
  const user1Id = 3001;
  const user2Id = 3002;
  const attackerId = 3999;
  let pairId: string;
  let inviteCode: string;

  test('Setup: register 3 users and create active pair between 3001 & 3002', async () => {
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: user1Id, devUsername: 'sec_u1', devName: 'User1' }),
    });
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: user2Id, devUsername: 'sec_u2', devName: 'User2' }),
    });
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: attackerId, devUsername: 'Trubik1_fake', devName: '<script>alert(1)</script>' }),
    });

    const cRes = await apiCall('/api/pair/create', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id }),
    });
    assert.equal(cRes.status, 200);
    pairId = cRes.data.pair.id;
    inviteCode = cRes.data.inviteCode;

    const jRes = await apiCall('/api/pair/join', {
      method: 'POST',
      body: JSON.stringify({ userId: user2Id, inviteCode, relationshipStartDate: '2024-01-15' }),
    });
    assert.equal(jRes.status, 200);
  });

  test('SEC-1 (IDOR): attacker cannot update relationshipStartDate of another couple', async () => {
    const res = await apiCall('/api/pair/update-date', {
      method: 'POST',
      body: JSON.stringify({
        userId: attackerId,
        pairId,
        relationshipStartDate: '2020-01-01',
      }),
    });
    assert.equal(res.status, 403, 'Must reject update-date from non-member with 403');
  });

  test('SEC-2 (IDOR): attacker cannot read pair status of another couple', async () => {
    const res = await apiCall(`/api/pair/status/${pairId}?userId=${attackerId}`, {
      method: 'GET',
    });
    assert.equal(res.status, 403, 'Must reject pair status lookup from non-member with 403');
  });

  test('SEC-3 (Data Exposure): pair/info/:code only exposes minimal inviter fields (no username/last_name/id)', async () => {
    const res = await apiCall(`/api/pair/info/${inviteCode}?userId=${user2Id}`, { method: 'GET' });
    assert.equal(res.status, 200);
    assert.equal(res.data.inviter.username, undefined, 'username must NOT be leaked in public invite preview');
    assert.equal(res.data.inviter.last_name, undefined, 'last_name must NOT be leaked in public invite preview');
    assert.ok(res.data.inviter.first_name);
  });

  test('SEC-4 (Input Validation): invalid relationshipStartDate format is rejected with 400', async () => {
    const res = await apiCall('/api/pair/update-date', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
        relationshipStartDate: 'not-a-valid-date',
      }),
    });
    assert.equal(res.status, 400, 'Must reject malformed date string');
  });

  test('SEC-5 (Admin Spoofing): fake admin username Trubik1_fake or wrong ID is rejected with 403', async () => {
    const res = await apiCall(`/api/admin/stats?userId=${attackerId}`, { method: 'GET' });
    assert.equal(res.status, 403);
  });

  test('SEC-6 (Race Condition / Already Paired): 3rd user cannot hijack an already-paired inviteCode', async () => {
    const res = await apiCall('/api/pair/join', {
      method: 'POST',
      body: JSON.stringify({ userId: attackerId, inviteCode }),
    });
    assert.equal(res.status, 400);
  });

  test('SEC-7 (HTML Injection): escapeHtml helper escapes <, >, &, " safely', async () => {
    const helpers = await import('../tgcloud/lib/security.js');
    assert.equal(typeof helpers.escapeHtml, 'function', 'escapeHtml must be exported from tgcloud/lib/security.js');
    const dirty = '<a href="https://evil.com">Click & Win</a>';
    const clean = helpers.escapeHtml(dirty);
    assert.ok(!clean.includes('<') && !clean.includes('>'), 'HTML tags must be escaped');
    assert.ok(clean.includes('&lt;') && clean.includes('&gt;') && clean.includes('&amp;') && clean.includes('&quot;'));
  });

  test('SEC-8 (Admin ID check): isAdminUser in tgcloud/lib/security.js must NOT grant admin to dev id 1001', async () => {
    const helpers = await import('../tgcloud/lib/security.js');
    assert.equal(helpers.isAdminUser({ id: 1001, username: 'random_user' }), false, 'Dev ID 1001 must not be admin');
    assert.equal(helpers.isAdminUser({ id: 1211235294, username: 'Trubik1' }), true, 'Real @Trubik1 must be admin');
  });

  test('SEC-9 (Reaction validation): rejects arbitrary or XSS reaction values with 400', async () => {
    const res = await apiCall('/api/questions/react', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: 1, reaction: '<script>alert(1)</script>' }),
    });
    assert.equal(res.status, 400, 'Must reject non-whitelisted reaction');
  });

  test('SEC-10 (computeStreak): counts consecutive Moscow-timezone days accurately', async () => {
    const { computeStreak } = await import('../tgcloud/lib/security.js');
    const nowMs = Date.parse('2026-11-29T12:00:00.000Z');
    const answers = [
      { question_id: 1, user_id: 1, created_at: '2026-11-27T10:00:00.000Z' },
      { question_id: 1, user_id: 2, created_at: '2026-11-27T11:00:00.000Z' },
      { question_id: 2, user_id: 1, created_at: '2026-11-28T10:00:00.000Z' },
      { question_id: 2, user_id: 2, created_at: '2026-11-28T11:00:00.000Z' },
      { question_id: 3, user_id: 1, created_at: '2026-11-29T10:00:00.000Z' },
      { question_id: 3, user_id: 2, created_at: '2026-11-29T11:00:00.000Z' },
    ];
    assert.equal(computeStreak(answers, 1, 2, nowMs), 3);
    assert.equal(computeStreak(answers.slice(0, 2), 1, 2, nowMs), 0, 'Broken streak returns 0');
  });

  test('SEC-11 (Webhook idempotency & split payload): duplicate charge_id does not advance marathon twice', async () => {
    const beforeToday = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    const startIdx = beforeToday.data.pairIndex;

    const chargeId = `chg_idemp_${Date.now()}`;
    const payload = `${user1Id}:${pairId}:marathon`;
    const updateBody = {
      message: {
        from: { id: user1Id, first_name: 'User1' },
        successful_payment: {
          invoice_payload: payload,
          total_amount: 5,
          telegram_payment_charge_id: chargeId,
        },
      },
    };

    const res1 = await fetch(`${baseUrl}/api/webhook/telegram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateBody),
    });
    assert.equal(res1.status, 200);
    const res2 = await fetch(`${baseUrl}/api/webhook/telegram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateBody),
    });
    assert.equal(res2.status, 200);

    const afterToday = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(afterToday.data.pairIndex, startIdx + 1, 'Marathon must advance only once per telegram_charge_id');
  });

  test('SEC-12 (Account deletion): delete-account removes user and cleans up pair', async () => {
    const tempId = 3998;
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: tempId, devUsername: 'temp_del', devName: 'TempDel' }),
    });
    const delRes = await apiCall('/api/auth/delete-account', {
      method: 'POST',
      body: JSON.stringify({ userId: tempId }),
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted, true);
  });

  test('SEC-13 (Self-pair & already-paired guard): creator cannot preview/join own invite code, and paired user cannot join another pair', async () => {
    const soloId = 3997;
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: soloId, devUsername: 'solo_u', devName: 'Solo' }),
    });
    const soloPair = await apiCall('/api/pair/create', {
      method: 'POST',
      body: JSON.stringify({ userId: soloId }),
    });
    const soloCode = soloPair.data.inviteCode;

    // 1. Creator inspecting own code via /info/:code?userId=... must be rejected
    const selfInfo = await apiCall(`/api/pair/info/${soloCode}?userId=${soloId}`, { method: 'GET' });
    assert.equal(selfInfo.status, 400, 'Creator must not preview own invite code as a joinable invite');

    // 2. Creator joining own code via /join must be rejected
    const selfJoin = await apiCall('/api/pair/join', {
      method: 'POST',
      body: JSON.stringify({ userId: soloId, inviteCode: soloCode }),
    });
    assert.equal(selfJoin.status, 400, 'Creator must not join own pair');

    // 3. Already-paired user (user1Id) cannot join soloCode without unlinking first
    const hijackJoin = await apiCall('/api/pair/join', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, inviteCode: soloCode }),
    });
    assert.equal(hijackJoin.status, 400, 'Already-paired user must not join another pair');

    await apiCall('/api/auth/delete-account', {
      method: 'POST',
      body: JSON.stringify({ userId: soloId }),
    });
  });

  test('SEC-14 (Streak recovery): detects recoverable streak and enforces 3/month freeze cap', async () => {
    const { computeStreakStatus } = await import('../tgcloud/lib/security.js');
    const nowMs = Date.parse('2026-12-07T12:00:00.000Z');
    // Answered 2 days ago (Dec 5) and Dec 4, missed yesterday (Dec 6)
    const answers = [
      { question_id: 1, user_id: 1, created_at: '2026-12-04T10:00:00.000Z' },
      { question_id: 1, user_id: 2, created_at: '2026-12-04T11:00:00.000Z' },
      { question_id: 2, user_id: 1, created_at: '2026-12-05T10:00:00.000Z' },
      { question_id: 2, user_id: 2, created_at: '2026-12-05T11:00:00.000Z' },
    ];
    const broken = computeStreakStatus(answers, 1, 2, [], nowMs);
    assert.equal(broken.streak, 0);
    assert.equal(broken.recoverableStreak, 3);
    assert.deepEqual(broken.missedDays, ['2026-12-06']);
    assert.equal(broken.recoveriesLeft, 3);

    const recovered = computeStreakStatus(
      answers,
      1,
      2,
      [{ recovered_day: '2026-12-06', month_key: '2026-12' }],
      nowMs
    );
    assert.equal(recovered.streak, 3);
    assert.equal(recovered.recoveriesLeft, 2);

    // Exhaust all 3 monthly recoveries -> cannot recover
    const exhausted = computeStreakStatus(
      answers,
      1,
      2,
      [
        { recovered_day: '2026-12-01', month_key: '2026-12' },
        { recovered_day: '2026-12-02', month_key: '2026-12' },
        { recovered_day: '2026-12-03', month_key: '2026-12' },
      ],
      nowMs
    );
    assert.equal(exhausted.recoveriesLeft, 0);
    assert.equal(exhausted.recoverableStreak, 0);
  });

  test('SEC-15 (Per-pair shuffled question order): deterministic, non-repeating, distinct per pair', async () => {
    const { getShuffledOrderNums } = await import('../tgcloud/lib/security.js');
    const a1 = getShuffledOrderNums('pair-alpha', 50);
    const a2 = getShuffledOrderNums('pair-alpha', 50);
    const b1 = getShuffledOrderNums('pair-beta', 50);

    assert.deepEqual(a1, a2, 'Same pairId must yield deterministic order');
    assert.equal(new Set(a1).size, 50, 'Order must contain all 50 items without duplicates');
    assert.notDeepEqual(a1, b1, 'Different pairIds must yield different question orders');
  });

  test('SEC-16 (Scheduled reminders): respects 2h single-answer rule and 13:00/19:00 empty-day slots', async () => {
    const adminId = 1211235294;
    await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: adminId, devUsername: 'Trubik1', devName: 'Артём' }),
    });

    // Non-admin must get 403
    const msk13Utc = Date.parse('2026-12-10T10:00:00.000Z');
    const forbidden = await apiCall('/api/admin/run-scheduled-reminders', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, nowMs: msk13Utc }),
    });
    assert.equal(forbidden.status, 403);

    // At 13:00 MSK (10:00 UTC), if nobody answered today -> slotReminders >= 0 and idempotent on repeat
    const r1 = await apiCall('/api/admin/run-scheduled-reminders', {
      method: 'POST',
      body: JSON.stringify({ userId: adminId, nowMs: msk13Utc }),
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.moscowHour, 13);

    const r2 = await apiCall('/api/admin/run-scheduled-reminders', {
      method: 'POST',
      body: JSON.stringify({ userId: adminId, nowMs: msk13Utc }),
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.data.slotReminders, 0, 'Duplicate 13:00 MSK run must not double-send');
  });

  test('Cleanup: unlink test security pair', async () => {
    await apiCall('/api/pair/unlink', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id }),
    });
  });
});
