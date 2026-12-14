// HTTP-level tests for the Express route layer:
//   server/routes/pair.ts, server/routes/questions.ts, server/routes/store.ts
//
// The routers are mounted on a real Express app listening on an ephemeral port and
// exercised over HTTP, so status codes, JSON bodies and the state they leave behind
// are all asserted. Their server-side dependencies (server/db.ts, server/config.ts,
// server/telegram.ts) are swapped for the in-memory fakes in tests/_routes_stubs.mjs
// by the loader hooks in tests/_routes_hooks.mjs: the user's real database and the
// real Bot API are never touched.
import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { register } from 'node:module';

// Must run before the route modules are imported below.
register('./_routes_hooks.mjs', import.meta.url);

const stubs = await import('./_routes_stubs.mjs');
const { state, config, telegram } = stubs;
const { default: express } = await import('express');
const { pairRouter } = await import('../server/routes/pair.ts');
const { questionsRouter } = await import('../server/routes/questions.ts');
const { storeRouter, STORE_ITEMS_CONFIG } = await import('../server/routes/store.ts');
const { ALLOWED_REACTIONS } = await import('../tgcloud/lib/security.js');

let server;
let baseUrl;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/pair', pairRouter);
  app.use('/api/questions', questionsRouter);
  app.use('/api/store', storeRouter);

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  stubs.resetState();
});

async function call(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const get = (path) => call('GET', path);
const post = (path, body) => call('POST', path, body ?? {});

function assertError(res, status, error) {
  assert.equal(res.status, status, `expected ${status}, got ${res.status} (${JSON.stringify(res.body)})`);
  assert.equal(res.body.ok, false);
  if (error !== undefined) assert.equal(res.body.error, error);
}

// A paired couple: user 1001 + user 1002 in pair 'pair_test'.
function setupPair(overrides = {}) {
  const user1 = stubs.addUser(1001, { first_name: 'Аня' });
  const user2 = stubs.addUser(1002, { first_name: 'Борис' });
  const pair = stubs.addPair('pair_test', {
    user1_id: 1001,
    user2_id: 1002,
    status: 'accepted',
    relationship_start_date: '2025-01-01',
    ...overrides,
  });
  user1.pair_id = pair.id;
  user2.pair_id = pair.id;
  return { user1, user2, pair };
}

describe('GET /api/pair/info/:code', () => {
  test('unknown invite code is 404', async () => {
    const res = await get('/api/pair/info/NOPE12');
    assertError(res, 404, 'Код пары не найден');
  });

  test('inviter opening their own code is rejected with 400', async () => {
    stubs.addUser(1001);
    stubs.addPair('pair_abc123', { user1_id: 1001, invite_code: 'ABC123' });
    const res = await get('/api/pair/info/ABC123?userId=1001');
    assertError(res, 400, 'Это ваш собственный код приглашения — отправьте его партнёру');
  });

  test('code of a pair that already has a partner is rejected for another caller', async () => {
    setupPair();
    state.pairs.get('pair_test').invite_code = 'TAKEN1';
    const res = await get('/api/pair/info/TAKEN1?userId=2002');
    assertError(res, 400, 'К этой паре уже подключён другой партнёр');
  });

  test('lowercase code with a PAIR_ prefix is normalised and resolves', async () => {
    stubs.addUser(1001, { first_name: 'Аня' });
    stubs.addPair('pair_pending', {
      user1_id: 1001,
      invite_code: 'ABC123',
      relationship_start_date: '2025-01-01',
    });
    const res = await get('/api/pair/info/pair_abc123?userId=2002');
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(res.body.inviteCode, 'ABC123');
    assert.equal(res.body.relationshipStartDate, '2025-01-01');
    assert.equal(res.body.inviter.first_name, 'Аня');
  });
});

describe('GET /api/pair/status/:id', () => {
  test('unknown pair is 404', async () => {
    const res = await get('/api/pair/status/pair_missing?userId=1001');
    assertError(res, 404, 'Пара не найдена');
  });

  test('a non-member gets 403', async () => {
    setupPair();
    const res = await get('/api/pair/status/pair_test?userId=9999');
    assertError(res, 403, 'Forbidden');
  });

  test('missing userId is 403, not 200', async () => {
    setupPair();
    const res = await get('/api/pair/status/pair_test');
    assertError(res, 403, 'Forbidden');
  });

  test('a member sees the pair and the partner profile', async () => {
    setupPair();
    const res = await get('/api/pair/status/pair_test?userId=1001');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, 'accepted');
    assert.equal(res.body.isPaired, true);
    assert.equal(res.body.partner.id, 1002);
  });
});

describe('POST /api/pair/create', () => {
  test('without userId is 400', async () => {
    const res = await post('/api/pair/create', {});
    assertError(res, 400, 'User ID is required');
  });

  test('for an unknown user is 404', async () => {
    const res = await post('/api/pair/create', { userId: 4242 });
    assertError(res, 404, 'User not found');
  });

  test('creates a pending pair, links the user and returns invite links', async () => {
    stubs.addUser(1001);
    const res = await post('/api/pair/create', { userId: 1001, relationshipStartDate: '2025-05-20' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.match(res.body.inviteCode, /^[0-9A-F]{6}$/, 'invite code is 6 hex characters');
    assert.equal(res.body.pair.user1_id, 1001);
    assert.equal(res.body.pair.status, 'pending');
    assert.equal(res.body.pair.relationship_start_date, '2025-05-20');
    assert.equal(res.body.botInviteLink, `https://t.me/test_couple_bot?start=pair_${res.body.inviteCode}`);
    assert.equal(
      res.body.webAppInviteLink,
      `https://t.me/test_couple_bot/app?startapp=pair_${res.body.inviteCode}`
    );

    assert.equal(state.pairs.size, 1, 'exactly one pair row was written');
    assert.equal(state.users.get(1001).pair_id, res.body.pair.id, 'user was linked to the new pair');
  });

  test('is idempotent for a user with a pending pair (no duplicate rows)', async () => {
    stubs.addUser(1001);
    const first = await post('/api/pair/create', { userId: 1001 });
    const second = await post('/api/pair/create', { userId: 1001 });

    assert.equal(second.status, 200);
    assert.equal(second.body.inviteCode, first.body.inviteCode);
    assert.equal(second.body.pair.id, first.body.pair.id);
    assert.equal(state.pairs.size, 1);
  });
});

describe('POST /api/pair/join', () => {
  function pendingPair(code = 'ABC123') {
    const user1 = stubs.addUser(1001, { first_name: 'Аня' });
    const pair = stubs.addPair('pair_pending', { user1_id: 1001, invite_code: code, status: 'pending' });
    user1.pair_id = pair.id;
    stubs.addUser(1002);
    return pair;
  }

  test('without inviteCode is 400', async () => {
    const res = await post('/api/pair/join', { userId: 1002 });
    assertError(res, 400, 'User ID and inviteCode are required');
  });

  test('with an unknown code is 404', async () => {
    stubs.addUser(1002);
    const res = await post('/api/pair/join', { userId: 1002, inviteCode: 'ZZZZZZ' });
    assertError(res, 404, 'Пригласительный код не найден или устарел');
  });

  test('joining your own invite code is 400', async () => {
    pendingPair();
    const res = await post('/api/pair/join', { userId: 1001, inviteCode: 'ABC123' });
    assertError(res, 400, 'Вы не можете создать пару с самим собой');
  });

  test('joining a pair that already has another partner is 400', async () => {
    const pair = pendingPair();
    pair.user2_id = 1003;
    stubs.addUser(1002);
    const res = await post('/api/pair/join', { userId: 1002, inviteCode: 'ABC123' });
    assertError(res, 400, 'К этой паре уже подключен другой партнер');
  });

  test('a malformed relationship start date is 400', async () => {
    pendingPair();
    const res = await post('/api/pair/join', {
      userId: 1002,
      inviteCode: 'ABC123',
      relationshipStartDate: '01.02.2025',
    });
    assertError(res, 400, 'Некорректный формат даты (YYYY-MM-DD)');
    assert.equal(state.pairs.get('pair_pending').status, 'pending', 'pair was not accepted');
  });

  test('accepts the pair for both users and notifies the inviter', async () => {
    pendingPair();
    const res = await post('/api/pair/join', {
      userId: 1002,
      inviteCode: 'pair_abc123',
      relationshipStartDate: '2025-03-04',
    });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    const pair = state.pairs.get('pair_pending');
    assert.equal(pair.status, 'accepted');
    assert.equal(pair.user2_id, 1002);
    assert.equal(pair.relationship_start_date, '2025-03-04');
    assert.equal(state.users.get(1002).pair_id, 'pair_pending', 'joiner was linked to the pair');
    assert.equal(state.users.get(1001).pair_id, 'pair_pending', 'inviter stays linked');

    assert.equal(telegram.notifications.length, 1, 'inviter got exactly one notification');
    assert.equal(telegram.notifications[0].chatId, 1001);
    assert.match(telegram.notifications[0].text, /подключил\(ась\)|пара/i);
  });
});

describe('POST /api/pair/update-date', () => {
  test('without fields is 400', async () => {
    const res = await post('/api/pair/update-date', { pairId: 'pair_test' });
    assertError(res, 400, 'pairId and relationshipStartDate are required');
  });

  test('with a malformed date is 400', async () => {
    setupPair();
    const res = await post('/api/pair/update-date', { pairId: 'pair_test', userId: 1001, relationshipStartDate: '2025-1-1' });
    assertError(res, 400, 'Некорректный формат даты (YYYY-MM-DD)');
  });

  test('for an unknown pair is 404', async () => {
    const res = await post('/api/pair/update-date', { pairId: 'pair_missing', userId: 1001, relationshipStartDate: '2025-01-01' });
    assertError(res, 404, 'Пара не найдена');
  });

  test('for a non-member is 403', async () => {
    setupPair();
    const res = await post('/api/pair/update-date', { pairId: 'pair_test', userId: 9999, relationshipStartDate: '2025-01-01' });
    assertError(res, 403, 'Forbidden');
  });

  test('updates the date for a member', async () => {
    setupPair();
    const res = await post('/api/pair/update-date', { pairId: 'pair_test', userId: 1002, relationshipStartDate: '2024-12-31' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.pair.relationship_start_date, '2024-12-31');
    assert.equal(state.pairs.get('pair_test').relationship_start_date, '2024-12-31');
  });
});

describe('POST /api/pair/unlink', () => {
  test('without userId is 400', async () => {
    const res = await post('/api/pair/unlink', {});
    assertError(res, 400, 'userId is required');
  });

  test('for a user without a pair is 404', async () => {
    stubs.addUser(1001);
    const res = await post('/api/pair/unlink', { userId: 1001 });
    assertError(res, 404, 'User is not in a pair');
  });

  test('removes the pair, clears both users and notifies the partner', async () => {
    setupPair();
    state.answers.push({ id: 'ans_1', pair_id: 'pair_test', question_id: 1, user_id: 1001, answer_text: 'x' });
    state.packSpins.set('pair_test_spicy_18', { id: 'pair_test_spicy_18', pair_id: 'pair_test', pack_id: 'spicy_18' });

    const res = await post('/api/pair/unlink', { userId: 1001 });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(state.pairs.size, 0, 'pair row deleted');
    assert.equal(state.users.get(1001).pair_id, null);
    assert.equal(state.users.get(1002).pair_id, null);
    assert.equal(state.answers.length, 0, 'answers of the pair are deleted');
    assert.equal(state.packSpins.size, 0, 'pack spins of the pair are deleted');
    assert.equal(telegram.notifications.length, 1);
    assert.equal(telegram.notifications[0].chatId, 1002);
  });
});

describe('GET /api/questions/today', () => {
  test('without userId is 400', async () => {
    const res = await get('/api/questions/today');
    assertError(res, 400, 'userId is required');
  });

  test('for a user without a pair is 404', async () => {
    stubs.addUser(1001);
    const res = await get('/api/questions/today?userId=1001');
    assertError(res, 404, 'Пользователь еще не состоит в паре');
  });

  test('for a dangling pair_id is 404, not a 500', async () => {
    stubs.addUser(1001, { pair_id: 'pair_ghost' });
    const res = await get('/api/questions/today?userId=1001');
    assert.equal(res.status, 404);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error, 'Пара не найдена');
  });
});

describe('POST /api/questions/answer', () => {
  const validBody = { userId: 1001, questionId: 1 };

  test('without answerText is 400', async () => {
    setupPair();
    const res = await post('/api/questions/answer', { ...validBody });
    assertError(res, 400, 'Необходимо указать текст ответа');
  });

  test('with a whitespace-only answer is 400', async () => {
    setupPair();
    const res = await post('/api/questions/answer', { ...validBody, answerText: '   \n\t ' });
    assertError(res, 400, 'Необходимо указать текст ответа');
  });

  test('rejects 401 characters', async () => {
    setupPair();
    const res = await post('/api/questions/answer', { ...validBody, answerText: 'а'.repeat(401) });
    assertError(res, 400, 'Ответ не должен превышать 400 символов');
    assert.equal(state.answers.length, 0, 'nothing was stored for a rejected answer');
  });

  test('accepts exactly 400 characters and stores the answer', async () => {
    setupPair();
    const answerText = 'а'.repeat(400);
    const res = await post('/api/questions/answer', { ...validBody, answerText });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(res.body.myAnswer.length, 400);
    assert.equal(res.body.partnerAnswered, false);
    assert.equal(res.body.isRevealed, false);
    assert.equal(state.answers.length, 1);
    assert.equal(state.answers[0].answer_text.length, 400);
  });

  test('reveals both answers and flags a 100% match', async () => {
    setupPair();
    state.answers.push({
      id: 'ans_partner',
      pair_id: 'pair_test',
      question_id: 1,
      user_id: 1002,
      answer_text: '  один и тот же ответ ',
      rating: null,
    });

    const res = await post('/api/questions/answer', { ...validBody, answerText: 'один и тот же ответ' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.partnerAnswered, true);
    assert.equal(res.body.isRevealed, true);
    assert.equal(res.body.isMatch, true, 'answers differing only in case/whitespace still match');
    assert.equal(res.body.partnerAnswer, '  один и тот же ответ ');
  });

  test('overwrites the same user\'s previous answer instead of duplicating it', async () => {
    setupPair();
    await post('/api/questions/answer', { ...validBody, answerText: 'первый' });
    await post('/api/questions/answer', { ...validBody, answerText: 'второй' });

    assert.equal(state.answers.length, 1, 'one row per user per question');
    assert.equal(state.answers[0].answer_text, 'второй');
  });
});

describe('POST /api/questions/react', () => {
  const validReaction = [...ALLOWED_REACTIONS][0];

  test('rejects a reaction outside the allowed set', async () => {
    setupPair();
    const res = await post('/api/questions/react', { userId: 1001, questionId: 1, reaction: 'poop' });
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
  });

  test('rejects a reaction from a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/questions/react', { userId: 1001, questionId: 1, reaction: validReaction });
    assertError(res, 400, 'Пользователь не в паре');
  });

  test('rejects a reaction before both answers are revealed', async () => {
    setupPair();
    const res = await post('/api/questions/react', { userId: 1001, questionId: 1, reaction: validReaction });
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
    assert.match(res.body.error, /Раскрыт|раскрыт/);
  });
});

describe('POST /api/questions/rate', () => {
  test('rejects ratings outside 1..10', async () => {
    setupPair();
    for (const rating of [0, 11, -1, 100]) {
      const res = await post('/api/questions/rate', { userId: 1001, questionId: 1, rating });
      assertError(res, 400, 'Оценка должна быть от 1 до 10');
    }
  });

  test('rejects a missing rating', async () => {
    setupPair();
    const res = await post('/api/questions/rate', { userId: 1001, questionId: 1 });
    assertError(res, 400, 'Оценка должна быть от 1 до 10');
  });

  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/questions/rate', { userId: 1001, questionId: 1, rating: 8 });
    assertError(res, 400, 'Пользователь не в паре');
  });

  test('rejects rating unless both partners answered', async () => {
    setupPair();
    state.answers.push({ id: 'ans_1', pair_id: 'pair_test', question_id: 1, user_id: 1001, answer_text: 'a' });
    const res = await post('/api/questions/rate', { userId: 1001, questionId: 1, rating: 8 });
    assertError(res, 400, 'Оценить вопрос можно после раскрытия обоих ответов');
  });

  test('stores the rating once both answered', async () => {
    setupPair();
    state.answers.push(
      { id: 'ans_1', pair_id: 'pair_test', question_id: 1, user_id: 1001, answer_text: 'a', rating: null },
      { id: 'ans_2', pair_id: 'pair_test', question_id: 1, user_id: 1002, answer_text: 'b', rating: null }
    );

    const res = await post('/api/questions/rate', { userId: 1001, questionId: 1, rating: 9 });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(state.answers.find((a) => a.id === 'ans_1').rating, 9);
    assert.equal(state.answers.find((a) => a.id === 'ans_2').rating, null, 'partner rating untouched');
  });
});

describe('POST /api/questions/nudge', () => {
  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/questions/nudge', { userId: 1001 });
    assertError(res, 400, 'Пользователь не в паре');
  });

  test('rejects when the partner has not connected yet', async () => {
    const user1 = stubs.addUser(1001);
    const pair = stubs.addPair('pair_solo', { user1_id: 1001, status: 'pending' });
    user1.pair_id = pair.id;
    const res = await post('/api/questions/nudge', { userId: 1001 });
    assertError(res, 400, 'Партнер еще не подключен');
    assert.equal(telegram.notifications.length, 0);
  });

  test('notifies the partner', async () => {
    setupPair();
    const res = await post('/api/questions/nudge', { userId: 1001 });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(telegram.notifications.length, 1);
    assert.equal(telegram.notifications[0].chatId, 1002);
  });
});

describe('POST /api/questions/marathon', () => {
  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/questions/marathon', { userId: 1001 });
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
  });
});

describe('POST /api/questions/pack-spin', () => {
  test('requires userId and packId', async () => {
    const res = await post('/api/questions/pack-spin', { userId: 1001 });
    assertError(res, 400, 'userId and packId required');
  });

  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/questions/pack-spin', { userId: 1001, packId: 'spicy_18' });
    assertError(res, 400, 'Пользователь не в паре');
  });

  test('is 404 when the pack has no questions', async () => {
    setupPair();
    const res = await post('/api/questions/pack-spin', { userId: 1001, packId: 'spicy_18' });
    assertError(res, 404, 'Вопросы не найдены');
    assert.equal(state.packSpins.size, 0);
  });
});

describe('GET /api/questions/pack/:packId', () => {
  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await get('/api/questions/pack/spicy_18?userId=1001');
    assertError(res, 400, 'Пользователь не в паре');
  });

  test('is 403 for a pack that was neither bought nor spun', async () => {
    setupPair();
    const res = await get('/api/questions/pack/spicy_18?userId=1001');
    assertError(res, 403, 'Этот пак ещё не открыт');
  });

  test('is 404 when the opened pack has no questions', async () => {
    setupPair();
    state.purchases.push({
      id: 'pur_1',
      user_id: 1001,
      pair_id: 'pair_test',
      item_type: 'pack',
      item_id: 'spicy_18',
      stars_amount: 25,
    });
    const res = await get('/api/questions/pack/spicy_18?userId=1001');
    assertError(res, 404, 'Вопросы не найдены');
  });
});

describe('GET /api/store/items', () => {
  test('returns the catalogue with unique ids and positive prices', async () => {
    const res = await get('/api/store/items');

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.items.length, STORE_ITEMS_CONFIG.length);

    const ids = res.body.items.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, 'store item ids are unique');
    for (const item of res.body.items) {
      assert.ok(item.title && item.description, `${item.id} has copy`);
      assert.ok(Number.isInteger(item.starsAmount) && item.starsAmount > 0, `${item.id} has a positive stars price`);
      assert.equal(item.isPurchased, false, `${item.id} is not purchased for an anonymous caller`);
      assert.equal(item.hasSpunDemo, false);
    }
  });

  test('flags purchased packs and spun demos for the caller', async () => {
    setupPair();
    state.purchases.push({
      id: 'pur_1',
      user_id: 1001,
      pair_id: 'pair_test',
      item_type: 'pack',
      item_id: 'spicy_18',
      stars_amount: 25,
    });
    state.packSpins.set('pair_test_fun_quirks', {
      id: 'pair_test_fun_quirks',
      pair_id: 'pair_test',
      pack_id: 'fun_quirks',
      demo_question_id: 1,
      spun_by_user_id: 1001,
    });

    const res = await get('/api/store/items?userId=1001');
    assert.equal(res.status, 200);

    const byId = new Map(res.body.items.map((item) => [item.id, item]));
    assert.equal(byId.get('spicy_18').isPurchased, true);
    assert.equal(byId.get('fun_quirks').hasSpunDemo, true);
    assert.equal(byId.get('fun_quirks').isPurchased, false);
    assert.equal(byId.get('marathon').isPurchased, false, 'non-pack items are never "purchased"');
  });
});

describe('POST /api/store/create-invoice', () => {
  test('requires userId and itemId', async () => {
    const res = await post('/api/store/create-invoice', { userId: 1001 });
    assertError(res, 400, 'userId and itemId are required');
  });

  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/store/create-invoice', { userId: 1001, itemId: 'spicy_18' });
    assertError(res, 400, 'Сначала подключите половинку');
  });

  test('is 404 for an unknown item', async () => {
    setupPair();
    const res = await post('/api/store/create-invoice', { userId: 1001, itemId: 'no_such_item' });
    assertError(res, 404, 'Товар не найден');
    assert.equal(telegram.invoices.length, 0, 'no invoice was requested from Telegram');
  });

  test('returns an invoice link priced from the catalogue', async () => {
    setupPair();
    const spicy = STORE_ITEMS_CONFIG.find((item) => item.id === 'spicy_18');
    const res = await post('/api/store/create-invoice', { userId: 1001, itemId: 'spicy_18' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(res.body.invoiceLink, 'https://t.me/$test_invoice_link');
    assert.equal(res.body.starsAmount, spicy.starsAmount);

    assert.equal(telegram.invoices.length, 1);
    assert.equal(telegram.invoices[0].title, spicy.title);
    assert.equal(telegram.invoices[0].payload, `1001:pair_test:spicy_18`);
  });

  test('surfaces a Telegram invoice failure as 500 with the reason', async () => {
    setupPair();
    telegram.invoiceResult = { ok: false, error: 'Bot is not a valid invoice issuer' };
    const res = await post('/api/store/create-invoice', { userId: 1001, itemId: 'spicy_18' });
    assert.equal(res.status, 500);
    assert.equal(res.body.ok, false);
    assert.equal(res.body.error, 'Bot is not a valid invoice issuer');
  });
});

describe('POST /api/store/mock-purchase', () => {
  const body = { userId: 1001, itemId: 'spicy_18' };

  test('is refused when the server is not in dev mode', async () => {
    setupPair();
    config.isDev = false;
    const res = await post('/api/store/mock-purchase', body);
    assert.equal(res.status, 403);
    assert.equal(res.body.ok, false);
    assert.equal(state.purchases.length, 0, 'nothing was granted');
  });

  test('rejects a user who is not in a pair', async () => {
    stubs.addUser(1001);
    const res = await post('/api/store/mock-purchase', body);
    assertError(res, 400, 'Сначала подключите половинку');
  });

  test('records the purchase in dev mode', async () => {
    setupPair();
    const res = await post('/api/store/mock-purchase', body);

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.ok, true);
    assert.equal(state.purchases.length, 1);
    assert.equal(state.purchases[0].pair_id, 'pair_test');
    assert.equal(state.purchases[0].item_id, 'spicy_18');
    assert.equal(state.purchases[0].item_type, 'pack');
  });
});

after(() => {
  // Guards the in-memory db: a route that issues SQL the stub does not model
  // would surface as an unexpected 500, so every such statement is collected.
  assert.deepEqual(
    state.unhandled,
    [],
    `routes issued SQL the in-memory stub does not model: ${state.unhandled.join(' | ')}`
  );
});
