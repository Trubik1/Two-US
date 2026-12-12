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

describe('Couple Q&A Automated Test Suite', () => {
  let user1Id = 1001;
  let user2Id = 2002;
  let pairId: string;
  let inviteCode: string;
  let questionId: number;

  test('1. Health check endpoint responds OK', async () => {
    const { status, data } = await apiCall('/api/health', { method: 'GET' });
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  test('2. Admin User Auth (@Trubik1) has admin permissions and NO fake partner', async () => {
    const { status, data } = await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({
        devUserId: user1Id,
        devUsername: 'Trubik1',
        devName: 'Артём',
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.id, user1Id);
    assert.equal(data.user.username, 'Trubik1');
    assert.equal(data.user.is_admin, true);
    assert.equal(data.partner, null, 'Partner must be null (no Alice mock!)');
  });

  test('3. Regular User Auth has NO admin permissions and NO fake partner', async () => {
    const { status, data } = await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({
        devUserId: user2Id,
        devUsername: 'real_partner',
        devName: 'Второй Партнёр',
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.user.id, user2Id);
    assert.equal(data.user.is_admin, false);
    assert.equal(data.partner, null, 'Partner must be null for new user');
  });

  test('4. User 1 creates pair: generates 6-char code and pending status', async () => {
    const { status, data } = await apiCall('/api/pair/create', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(data.pair);
    assert.equal(data.pair.user1_id, user1Id);
    assert.equal(data.pair.user2_id, null);
    assert.equal(data.pair.status, 'pending');
    assert.equal(data.pair.invite_code.length, 6);

    pairId = data.pair.id;
    inviteCode = data.pair.invite_code;
  });

  test('5. User 2 looks up invite code before joining', async () => {
    const { status, data } = await apiCall(`/api/pair/info/${inviteCode}`, { method: 'GET' });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.inviteCode, inviteCode);
    assert.equal(data.inviter.first_name, 'Артём');
  });

  test('6. User 2 joins pair with mutual consent and relationship start date', async () => {
    const startDate = '2024-05-10';
    const { status, data } = await apiCall('/api/pair/join', {
      method: 'POST',
      body: JSON.stringify({
        userId: user2Id,
        inviteCode,
        relationshipStartDate: startDate,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.pair.user2_id, user2Id);
    assert.equal(data.pair.status, 'accepted');
    assert.equal(data.pair.relationship_start_date, startDate);
  });

  test('7. Update relationship start date', async () => {
    const newDate = '2023-11-20';
    const { status, data } = await apiCall('/api/pair/update-date', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
        relationshipStartDate: newDate,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.pair.relationship_start_date, newDate);
  });

  test('8. Retrieve today question for the pair', async () => {
    const { status, data } = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(data.question);
    assert.equal(data.myAnswer, null);
    assert.equal(data.partnerAnswered, false);
    assert.equal(data.isRevealed, false);
    assert.equal(data.partnerAnswer, null);

    questionId = data.question.id;
  });

  test('9. Blind reveal flow: User 1 answers -> hidden from User 2 until User 2 answers', async () => {
    // User 1 answers
    const ans1 = 'Твои глаза и отличное чувство юмора!';
    const res1 = await apiCall('/api/questions/answer', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        questionId,
        answerText: ans1,
      }),
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.data.ok, true);
    assert.equal(res1.data.myAnswer, ans1);
    assert.equal(res1.data.partnerAnswered, false);
    assert.equal(res1.data.isRevealed, false);
    assert.equal(res1.data.partnerAnswer, null, 'Partner answer must be hidden');

    // User 2 checks today question before answering: sees partner has answered, but content is hidden!
    const checkUser2 = await apiCall(`/api/questions/today?userId=${user2Id}`, { method: 'GET' });
    assert.equal(checkUser2.status, 200);
    assert.equal(checkUser2.data.partnerAnswered, true);
    assert.equal(checkUser2.data.isRevealed, false);
    assert.equal(checkUser2.data.partnerAnswer, null, 'Must NOT be revealed before user 2 answers');

    // User 2 answers
    const ans2 = 'Твоя забота и как ты внимательно слушаешь.';
    const res2 = await apiCall('/api/questions/answer', {
      method: 'POST',
      body: JSON.stringify({
        userId: user2Id,
        questionId,
        answerText: ans2,
      }),
    });
    assert.equal(res2.status, 200);
    assert.equal(res2.data.ok, true);
    assert.equal(res2.data.isRevealed, true, 'Both answered -> isRevealed must be true');
    assert.equal(res2.data.myAnswer, ans2);
    assert.equal(res2.data.partnerAnswer, ans1, 'Now User 1 answer is visible to User 2');

    // User 1 checks today question: now also sees both answers revealed!
    const checkUser1 = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(checkUser1.data.isRevealed, true);
    assert.equal(checkUser1.data.myAnswer, ans1);
    assert.equal(checkUser1.data.partnerAnswer, ans2);

    // Editing answer after reveal must be blocked
    const editAfterReveal = await apiCall('/api/questions/answer', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        questionId,
        answerText: 'Попытка подменить ответ',
      }),
    });
    assert.equal(editAfterReveal.status, 400);
    assert.equal(editAfterReveal.data.ok, false);
  });

  test('10. Store returns all 5 thematic question packs', async () => {
    const { status, data } = await apiCall('/api/store/items', { method: 'GET' });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    const packs = data.items.filter((i: any) => i.itemType === 'pack');
    assert.equal(packs.length, 5);
    const ids = packs.map((i: any) => i.id);
    assert.ok(ids.includes('spicy_18'));
    assert.ok(ids.includes('psychology_deep'));
    assert.ok(ids.includes('future_values'));
    assert.ok(ids.includes('memories_early'));
    assert.ok(ids.includes('fun_quirks'));
  });

  test('11. Admin access control: unauthorized non-admin user is rejected with 403', async () => {
    const { status, data } = await apiCall(`/api/admin/stats?userId=${user2Id}`, { method: 'GET' });
    assert.equal(status, 403);
    assert.equal(data.ok, false);
    assert.equal(data.error, 'Forbidden: Admin access only');
  });

  test('12. Admin access control: authorized admin (@Trubik1) gets stats', async () => {
    const { status, data } = await apiCall(`/api/admin/stats?userId=${user1Id}`, { method: 'GET' });
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.ok(data.stats.totalUsers >= 2);
    assert.ok(data.stats.totalPairs >= 1);
    assert.ok(data.stats.totalAnswers >= 2);
  });

  test('13. Admin jumps to question #42', async () => {
    const { status, data } = await apiCall('/api/admin/set-question', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
        questionIndex: 42,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);

    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(todayRes.data.pairIndex, 42);
  });

  test('14. Admin resets answers for current question', async () => {
    const { status, data } = await apiCall('/api/admin/reset-answers', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);

    const check = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(check.data.myAnswer, null);
    assert.equal(check.data.partnerAnswered, false);
    assert.equal(check.data.isRevealed, false);
  });

  test('15. Admin forces reveal for question', async () => {
    // User 1 answers first
    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    const currentQId = todayRes.data.question.id;

    await apiCall('/api/questions/answer', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        questionId: currentQId,
        answerText: 'Админ тест',
      }),
    });

    // Admin triggers force reveal
    const { status, data } = await apiCall('/api/admin/force-reveal', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
        questionId: currentQId,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);

    const check = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(check.data.isRevealed, true, 'Must be revealed after admin force reveal');
    assert.ok(check.data.streak >= 1, 'Streak should be >= 1 when both answered today');
  });

  test('15b. Notifications toggle updates user preference', async () => {
    const offRes = await apiCall('/api/auth/notifications', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, enabled: false }),
    });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.data.notifications_enabled, false);

    const onRes = await apiCall('/api/auth/notifications', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, enabled: true }),
    });
    assert.equal(onRes.status, 200);
    assert.equal(onRes.data.notifications_enabled, true);
  });

  test('15c. Partner reaction persists and is returned on today question', async () => {
    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    const qId = todayRes.data.question.id;

    const reactRes = await apiCall('/api/questions/react', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: qId, reaction: '❤️' }),
    });
    assert.equal(reactRes.status, 200);
    assert.equal(reactRes.data.reaction, '❤️');

    const check = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(check.data.partnerReaction, '❤️');

    const partnerCheck = await apiCall(`/api/questions/today?userId=${user2Id}`, { method: 'GET' });
    assert.equal(partnerCheck.data.myReaction, '❤️', 'Partner must see myReaction on their own answer');

    const repeatRes = await apiCall('/api/questions/react', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: qId, reaction: '❤️' }),
    });
    assert.equal(repeatRes.status, 200);
    assert.equal(repeatRes.data.skipped, true, 'Duplicate same reaction must not resend notification');
  });

  test('15d. Pack roulette gives 1 free demo spin per pair+pack without repeats', async () => {
    const spin1 = await apiCall('/api/questions/pack-spin', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, packId: 'spicy_18' }),
    });
    assert.equal(spin1.status, 200);
    assert.equal(spin1.data.isDemo, true);
    assert.equal(spin1.data.alreadySpun, false);
    assert.equal(spin1.data.reelItems.length, 24);
    const spunQId = spin1.data.question.id;

    // Partner spinning same unpurchased pack gets the same demo question without a second free spin
    const spin2 = await apiCall('/api/questions/pack-spin', {
      method: 'POST',
      body: JSON.stringify({ userId: user2Id, packId: 'spicy_18' }),
    });
    assert.equal(spin2.status, 200);
    assert.equal(spin2.data.isDemo, true);
    assert.equal(spin2.data.alreadySpun, true);
    assert.equal(spin2.data.question.id, spunQId);

    // Demo question is playable via pack endpoint
    const packQ = await apiCall(`/api/questions/pack/spicy_18?userId=${user1Id}`, { method: 'GET' });
    assert.equal(packQ.status, 200);
    assert.equal(packQ.data.question.id, spunQId);
    assert.equal(packQ.data.isPurchased, false);
  });

  test('15e. Admin stats includes product analytics', async () => {
    const { status, data } = await apiCall(`/api/admin/stats?userId=${user1Id}`, { method: 'GET' });
    assert.equal(status, 200);
    assert.ok(data.analytics, 'analytics object must be present');
    assert.ok(data.analytics.activeTodayPairs >= 1);
    assert.equal(typeof data.analytics.totalStarsEarned, 'number');
  });

  test('16. Admin unlocks all 5 thematic packs for pair', async () => {
    const { status, data } = await apiCall('/api/admin/unlock-all-packs', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);

    const storeRes = await apiCall(`/api/store/items?userId=${user1Id}`, { method: 'GET' });
    assert.equal(storeRes.data.ok, true);
    const packs = storeRes.data.items.filter((i: any) => i.itemType === 'pack');
    for (const item of packs) {
      assert.equal(item.isPurchased, true, `Pack ${item.id} should be marked purchased`);
    }

    // Playable thematic pack question retrieval
    const packQ = await apiCall(`/api/questions/pack/spicy_18?userId=${user1Id}`, { method: 'GET' });
    assert.equal(packQ.status, 200);
    assert.equal(packQ.data.ok, true);
    assert.equal(packQ.data.question.pack_id, 'spicy_18');
    assert.ok(packQ.data.totalInPack >= 20);
  });

  test('16b. Question interest rating (1-10) validates range and updates admin analytics', async () => {
    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    const qId = todayRes.data.question.id;

    // Invalid ratings rejected
    const lowRes = await apiCall('/api/questions/rate', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: qId, rating: 0 }),
    });
    assert.equal(lowRes.status, 400);

    const highRes = await apiCall('/api/questions/rate', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: qId, rating: 11 }),
    });
    assert.equal(highRes.status, 400);

    // Valid rating accepted (question was revealed in test 15)
    const okRes = await apiCall('/api/questions/rate', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: qId, rating: 9 }),
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data.rating, 9);

    const afterToday = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(afterToday.data.myRating, 9);

    const statsRes = await apiCall(`/api/admin/stats?userId=${user1Id}`, { method: 'GET' });
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.data.analytics.questionRatings.totalRatings >= 1);
  });

  test('16c. Custom question is scheduled for tomorrow when today already has an answer', async () => {
    const customRes = await apiCall('/api/questions/custom', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionText: 'Наш тайный вопрос на завтра?' }),
    });
    assert.equal(customRes.status, 200);
    assert.equal(customRes.data.ok, true);
    assert.ok(customRes.data.scheduledFor, 'scheduledFor must be set when today already has answers');

    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    assert.equal(todayRes.data.pendingCustomQuestion?.questionText, 'Наш тайный вопрос на завтра?');
  });

  test('16d. Admin questions manager: list, create, update, and delete (blocking answered questions)', async () => {
    const listRes = await apiCall(`/api/admin/questions?userId=${user1Id}`, { method: 'GET' });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.ok, true);
    assert.ok(listRes.data.questions.length >= 160);

    // Create new question in daily_free
    const createRes = await apiCall('/api/admin/create-question', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, packId: 'daily_free', questionText: 'Тестовый вопрос админа?' }),
    });
    assert.equal(createRes.status, 200);
    const createdId = createRes.data.question.id;

    // Update created question
    const updRes = await apiCall('/api/admin/update-question', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: createdId, questionText: 'Обновлённый вопрос админа!' }),
    });
    assert.equal(updRes.status, 200);

    // Delete created (unanswered) question
    const delRes = await apiCall('/api/admin/delete-question', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: createdId }),
    });
    assert.equal(delRes.status, 200);

    // Block deleting an already-answered question
    const todayRes = await apiCall(`/api/questions/today?userId=${user1Id}`, { method: 'GET' });
    const answeredQId = todayRes.data.question.id;
    const blockedDel = await apiCall('/api/admin/delete-question', {
      method: 'POST',
      body: JSON.stringify({ userId: user1Id, questionId: answeredQId }),
    });
    assert.equal(blockedDel.status, 400);
  });

  test('17. Admin unlinks/resets pair: accounts become free to test again', async () => {
    const { status, data } = await apiCall('/api/admin/reset-pair', {
      method: 'POST',
      body: JSON.stringify({
        userId: user1Id,
        pairId,
      }),
    });
    assert.equal(status, 200);
    assert.equal(data.ok, true);

    const user1Check = await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: user1Id, devUsername: 'Trubik1' }),
    });
    assert.equal(user1Check.data.pair, null);
    assert.equal(user1Check.data.partner, null);

    const user2Check = await apiCall('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ devUserId: user2Id, devUsername: 'real_partner' }),
    });
    assert.equal(user2Check.data.pair, null);
    assert.equal(user2Check.data.partner, null);
  });
});
