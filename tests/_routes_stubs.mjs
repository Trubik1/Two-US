// Test-only stand-in for the server modules the route layer talks to:
//   server/db.ts      -> `db` (in-memory SQLite-shaped fake)
//   server/config.ts  -> `config`
//   server/telegram.ts -> the Bot API helpers
// wires tests/_routes_hooks.mjs resolves all three to this file, so the routes under
// test run their real logic against controllable state instead of the user's database.

export const config = {
  port: 3001,
  telegramBotToken: 'test-token',
  telegramBotUsername: '@test_couple_bot',
  appUrl: 'https://app.test.local/',
  isDev: true,
};

export const telegram = {
  notifications: [],
  deleted: [],
  invoices: [],
  // Set to { ok: false, error: '...' } to force a failing invoice link.
  invoiceResult: null,
};

export async function sendTelegramNotification(chatId, text, extra) {
  telegram.notifications.push({ chatId, text, extra });
  return 900 + telegram.notifications.length;
}

export async function deleteTelegramMessage(chatId, messageId) {
  telegram.deleted.push({ chatId, messageId });
  return true;
}

export async function createTelegramInvoiceLink(params) {
  telegram.invoices.push(params);
  if (telegram.invoiceResult) return telegram.invoiceResult;
  return { ok: true, invoiceLink: 'https://t.me/$test_invoice_link' };
}

export function validateTelegramInitData() {
  return { isValid: false };
}

// ---------------------------------------------------------------------------
// In-memory store shaped like the tables the routes touch.
// ---------------------------------------------------------------------------

export const state = { unhandled: [] };

export function resetState() {
  state.users = new Map();
  state.pairs = new Map();
  state.answers = [];
  state.purchases = [];
  state.packSpins = new Map();
  state.packs = new Map();
  state.questions = [];
  state.customQuestions = [];
  state.streakRecoveries = [];
  // state.unhandled is diagnostic only and deliberately survives resetState(),
  // so the test file can assert at the end that no route touched unmocked SQL.
  telegram.notifications.length = 0;
  telegram.deleted.length = 0;
  telegram.invoices.length = 0;
  telegram.invoiceResult = null;
  config.isDev = true;
  config.telegramBotUsername = '@test_couple_bot';
}

resetState();

export function addUser(id, overrides = {}) {
  const user = { id, first_name: `User${id}`, username: `user${id}`, photo_url: null, pair_id: null, ...overrides };
  state.users.set(id, user);
  return user;
}

export function addPair(id, overrides = {}) {
  const pair = {
    id,
    user1_id: null,
    user2_id: null,
    invite_code: id.replace(/^pair_/, '').slice(0, 6).toUpperCase(),
    status: 'pending',
    relationship_start_date: null,
    days_together: 1,
    current_question_index: 1,
    created_at: '2026-01-01 10:00:00',
    ...overrides,
  };
  state.pairs.set(id, pair);
  return pair;
}

export function addPack(id, overrides = {}) {
  const pack = { id, title: `Pack ${id}`, icon: 'Sparkles', ...overrides };
  state.packs.set(id, pack);
  return pack;
}

export function addPackQuestions(packId, texts) {
  const rows = texts.map((question_text, index) => ({
    id: index + 1,
    pack_id: packId,
    question_text,
    order_num: index + 1,
  }));
  state.questions.push(...rows);
  return rows;
}

// ---------------------------------------------------------------------------
// db.prepare(...) fake: matches the SQL text the routes issue and answers from
// `state`, mutating it for writes. Unknown SQL throws so a test can never pass
// on a silently missing branch.
// ---------------------------------------------------------------------------

const norm = (sql) => sql.replace(/\s+/g, ' ').trim();
const changes = (n) => ({ changes: n, lastInsertRowid: 0 });

const answersFor = (pairId) => state.answers.filter((a) => a.pair_id === pairId);
const userById = (id) => state.users.get(Number(id));

function selectUserProjection(user, keys) {
  if (!user) return undefined;
  const out = {};
  for (const key of keys) out[key] = user[key];
  return out;
}

const statements = [
  {
    sql: 'SELECT * FROM users WHERE id = ?',
    get: (id) => userById(id),
  },
  {
    sql: 'SELECT pair_id FROM users WHERE id = ?',
    get: (id) => {
      const user = userById(id);
      return user ? { pair_id: user.pair_id } : undefined;
    },
  },
  {
    sql: 'SELECT first_name, photo_url FROM users WHERE id = ?',
    get: (id) => selectUserProjection(userById(id), ['first_name', 'photo_url']),
  },
  {
    sql: 'SELECT id, first_name, username, photo_url FROM users WHERE id = ?',
    get: (id) => selectUserProjection(userById(id), ['id', 'first_name', 'username', 'photo_url']),
  },
  {
    sql: 'SELECT id, first_name, last_name, username, photo_url FROM users WHERE id = ?',
    get: (id) => selectUserProjection(userById(id), ['id', 'first_name', 'last_name', 'username', 'photo_url']),
  },
  {
    sql: "UPDATE users SET pair_id = ? WHERE id = ?",
    run: (pairId, id) => {
      const user = userById(id);
      if (!user) return changes(0);
      user.pair_id = pairId;
      return changes(1);
    },
  },
  {
    sql: 'UPDATE users SET pair_id = NULL WHERE id = ?',
    run: (id) => {
      const user = userById(id);
      if (!user) return changes(0);
      user.pair_id = null;
      return changes(1);
    },
  },
  {
    sql: 'SELECT * FROM pairs WHERE id = ?',
    get: (id) => state.pairs.get(id),
  },
  {
    sql: 'SELECT * FROM pairs WHERE UPPER(invite_code) = ?',
    get: (code) => {
      const wanted = String(code).toUpperCase();
      return [...state.pairs.values()].find((p) => String(p.invite_code).toUpperCase() === wanted);
    },
  },
  {
    sql: 'SELECT * FROM pairs WHERE user1_id = ? AND user2_id IS NULL LIMIT 1',
    get: (userId) => [...state.pairs.values()].find((p) => p.user1_id === Number(userId) && p.user2_id == null),
  },
  {
    sql: "INSERT INTO pairs (id, user1_id, invite_code, status, relationship_start_date, days_together, current_question_index) VALUES (?, ?, ?, 'pending', ?, 1, 1)",
    run: (id, user1Id, inviteCode, startDate) => {
      if (state.pairs.has(id)) throw new Error(`stub db: duplicate pair id ${id}`);
      addPair(id, {
        user1_id: Number(user1Id),
        invite_code: inviteCode,
        relationship_start_date: startDate ?? null,
      });
      return changes(1);
    },
  },
  {
    sql: "UPDATE pairs SET user2_id = ?, status = 'accepted', relationship_start_date = ? WHERE id = ? AND (user2_id IS NULL OR user2_id = ?)",
    run: (user2Id, startDate, pairId, expectedSameUser) => {
      const pair = state.pairs.get(pairId);
      if (!pair) return changes(0);
      if (!(pair.user2_id == null || pair.user2_id === Number(expectedSameUser))) return changes(0);
      pair.user2_id = Number(user2Id);
      pair.status = 'accepted';
      if (startDate != null) pair.relationship_start_date = startDate;
      return changes(1);
    },
  },
  {
    sql: 'UPDATE pairs SET relationship_start_date = ? WHERE id = ?',
    run: (startDate, pairId) => {
      const pair = state.pairs.get(pairId);
      if (!pair) return changes(0);
      pair.relationship_start_date = startDate;
      return changes(1);
    },
  },
  {
    sql: 'UPDATE pairs SET current_question_index = ? WHERE id = ?',
    run: (index, pairId) => {
      const pair = state.pairs.get(pairId);
      if (!pair) return changes(0);
      pair.current_question_index = index;
      return changes(1);
    },
  },
  {
    sql: 'UPDATE pairs SET current_question_index = current_question_index + 1 WHERE id = ?',
    run: (pairId) => {
      const pair = state.pairs.get(pairId);
      if (!pair) return changes(0);
      pair.current_question_index = (pair.current_question_index || 0) + 1;
      return changes(1);
    },
  },
  {
    sql: 'DELETE FROM pairs WHERE id = ?',
    run: (pairId) => changes(state.pairs.delete(pairId) ? 1 : 0),
  },
  {
    sql: 'DELETE FROM answers WHERE pair_id = ?',
    run: (pairId) => {
      const before = state.answers.length;
      state.answers = state.answers.filter((a) => a.pair_id !== pairId);
      return changes(before - state.answers.length);
    },
  },
  {
    sql: 'DELETE FROM custom_questions WHERE pair_id = ?',
    run: (pairId) => {
      const before = state.customQuestions.length;
      state.customQuestions = state.customQuestions.filter((q) => q.pair_id !== pairId);
      return changes(before - state.customQuestions.length);
    },
  },
  {
    sql: 'DELETE FROM pack_spins WHERE pair_id = ?',
    run: (pairId) => {
      let removed = 0;
      for (const [id, spin] of state.packSpins) {
        if (spin.pair_id === pairId) {
          state.packSpins.delete(id);
          removed += 1;
        }
      }
      return changes(removed);
    },
  },
  {
    sql: 'SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?',
    get: (pairId, questionId, userId) =>
      state.answers.find(
        (a) => a.pair_id === pairId && a.question_id === Number(questionId) && a.user_id === Number(userId)
      ),
  },
  {
    sql: 'SELECT * FROM answers WHERE pair_id = ?',
    all: (pairId) => answersFor(pairId),
  },
  {
    sql: 'SELECT created_at FROM answers WHERE pair_id = ?',
    all: (pairId) => answersFor(pairId).map((a) => ({ created_at: a.created_at })),
  },
  {
    sql: 'SELECT created_at FROM answers WHERE pair_id = ? AND question_id = ?',
    all: (pairId, questionId) =>
      answersFor(pairId)
        .filter((a) => a.question_id === Number(questionId))
        .map((a) => ({ created_at: a.created_at })),
  },
  {
    sql: 'SELECT id FROM answers WHERE pair_id = ? AND question_id = ? LIMIT 1',
    get: (pairId, questionId) => {
      const row = answersFor(pairId).find((a) => a.question_id === Number(questionId));
      return row ? { id: row.id } : undefined;
    },
  },
  {
    sql: 'UPDATE answers SET answer_text = ?, created_at = CURRENT_TIMESTAMP WHERE id = ?',
    run: (answerText, id) => {
      const row = state.answers.find((a) => a.id === id);
      if (!row) return changes(0);
      row.answer_text = answerText;
      row.created_at = new Date().toISOString().slice(0, 19).replace('T', ' ');
      return changes(1);
    },
  },
  {
    sql: 'INSERT INTO answers (id, pair_id, question_id, user_id, answer_text) VALUES (?, ?, ?, ?, ?)',
    run: (id, pairId, questionId, userId, answerText) => {
      state.answers.push({
        id,
        pair_id: pairId,
        question_id: Number(questionId),
        user_id: Number(userId),
        answer_text: answerText,
        rating: null,
        reaction: null,
        reaction_msg_id: null,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      });
      return changes(1);
    },
  },
  {
    sql: 'UPDATE answers SET rating = ? WHERE id = ?',
    run: (rating, id) => {
      const row = state.answers.find((a) => a.id === id);
      if (!row) return changes(0);
      row.rating = Number(rating);
      return changes(1);
    },
  },
  {
    sql: 'UPDATE answers SET reaction = ?, reaction_msg_id = ? WHERE id = ?',
    run: (reaction, messageId, id) => {
      const row = state.answers.find((a) => a.id === id);
      if (!row) return changes(0);
      row.reaction = reaction;
      row.reaction_msg_id = messageId;
      return changes(1);
    },
  },
  {
    sql: 'SELECT * FROM question_packs WHERE id = ?',
    get: (id) => state.packs.get(id),
  },
  {
    sql: 'SELECT * FROM questions WHERE pack_id = ? ORDER BY order_num ASC',
    all: (packId) =>
      state.questions.filter((q) => q.pack_id === packId).sort((a, b) => a.order_num - b.order_num),
  },
  {
    sql: 'SELECT id FROM purchases WHERE pair_id = ? AND item_id = ?',
    get: (pairId, itemId) => {
      const row = state.purchases.find((p) => p.pair_id === pairId && p.item_id === itemId);
      return row ? { id: row.id } : undefined;
    },
  },
  {
    sql: 'SELECT item_type, item_id FROM purchases WHERE pair_id = ?',
    all: (pairId) =>
      state.purchases
        .filter((p) => p.pair_id === pairId)
        .map((p) => ({ item_type: p.item_type, item_id: p.item_id })),
  },
  {
    sql: 'INSERT INTO purchases (id, user_id, pair_id, item_type, item_id, stars_amount, telegram_charge_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    run: (id, userId, pairId, itemType, itemId, starsAmount, chargeId) => {
      state.purchases.push({
        id,
        user_id: Number(userId),
        pair_id: pairId,
        item_type: itemType,
        item_id: itemId,
        stars_amount: Number(starsAmount),
        telegram_charge_id: chargeId,
      });
      return changes(1);
    },
  },
  {
    sql: 'SELECT * FROM pack_spins WHERE id = ?',
    get: (id) => state.packSpins.get(id),
  },
  {
    sql: 'SELECT pack_id FROM pack_spins WHERE pair_id = ?',
    all: (pairId) =>
      [...state.packSpins.values()].filter((s) => s.pair_id === pairId).map((s) => ({ pack_id: s.pack_id })),
  },
  {
    sql: 'INSERT INTO pack_spins (id, pair_id, pack_id, demo_question_id, spun_by_user_id) VALUES (?, ?, ?, ?, ?)',
    run: (id, pairId, packId, demoQuestionId, spunByUserId) => {
      state.packSpins.set(id, {
        id,
        pair_id: pairId,
        pack_id: packId,
        demo_question_id: demoQuestionId,
        spun_by_user_id: Number(spunByUserId),
      });
      return changes(1);
    },
  },
  {
    sql: "SELECT * FROM custom_questions WHERE pair_id = ? AND status = 'active' ORDER BY id ASC LIMIT 1",
    get: (pairId) =>
      state.customQuestions.find((q) => q.pair_id === pairId && q.status === 'active'),
  },
  {
    sql: "SELECT id FROM custom_questions WHERE pair_id = ? AND status = 'active' ORDER BY id ASC LIMIT 1",
    get: (pairId) => {
      const row = state.customQuestions.find((q) => q.pair_id === pairId && q.status === 'active');
      return row ? { id: row.id } : undefined;
    },
  },
  {
    sql: "SELECT * FROM custom_questions WHERE pair_id = ? AND status = 'scheduled' ORDER BY id ASC LIMIT 1",
    get: (pairId) =>
      state.customQuestions.find((q) => q.pair_id === pairId && q.status === 'scheduled'),
  },
  {
    sql: "UPDATE custom_questions SET status = 'active' WHERE id = ?",
    run: (id) => {
      const row = state.customQuestions.find((q) => q.id === id);
      if (!row) return changes(0);
      row.status = 'active';
      return changes(1);
    },
  },
  {
    sql: "UPDATE custom_questions SET status = 'completed' WHERE id = ?",
    run: (id) => {
      const row = state.customQuestions.find((q) => q.id === id);
      if (!row) return changes(0);
      row.status = 'completed';
      return changes(1);
    },
  },
  {
    sql: 'INSERT INTO custom_questions (pair_id, creator_user_id, question_text, status, scheduled_for) VALUES (?, ?, ?, ?, ?)',
    run: (pairId, creatorUserId, questionText, status, scheduledFor) => {
      const row = {
        id: state.customQuestions.length + 1,
        pair_id: pairId,
        creator_user_id: Number(creatorUserId),
        question_text: questionText,
        status,
        scheduled_for: scheduledFor,
      };
      state.customQuestions.push(row);
      return changes(1);
    },
  },
  {
    sql: 'SELECT * FROM streak_recoveries WHERE pair_id = ?',
    all: (pairId) => state.streakRecoveries.filter((r) => r.pair_id === pairId),
  },
];

function findStatement(sql) {
  const normalized = norm(sql);
  return statements.find((s) => s.sql === normalized);
}

function unexpected(sql, operation) {
  const normalized = norm(sql);
  state.unhandled.push(normalized);
  throw new Error(`stub db: unhandled ${operation} for SQL: ${normalized}`);
}

export const db = {
  prepare(sql) {
    const statement = findStatement(sql);
    return {
      get(...params) {
        if (!statement?.get) return unexpected(sql, 'get');
        return statement.get(...params);
      },
      all(...params) {
        if (!statement?.all) return unexpected(sql, 'all');
        return statement.all(...params);
      },
      run(...params) {
        if (!statement?.run) return unexpected(sql, 'run');
        return statement.run(...params);
      },
    };
  },
  exec(sql) {
    return unexpected(sql, 'exec');
  },
};
