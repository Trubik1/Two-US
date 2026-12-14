import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { deleteTelegramMessage, sendTelegramNotification } from '../telegram.js';
import { ALLOWED_REACTIONS, computeStreak, computeStreakStatus, escapeHtml, getShuffledOrderNums, getTomorrowMoscowDateStr, toMoscowDateStr } from '../../tgcloud/lib/security.js';

export const questionsRouter = Router();

function buildReelItems(pool: any[], winningQ: any, length = 24, winIndex = 19) {
  const items = [];
  for (let i = 0; i < length; i++) {
    const q = i === winIndex ? winningQ : pool[Math.floor(Math.random() * pool.length)];
    items.push({ id: q.id, question_text: q.question_text, order_num: q.order_num });
  }
  return items;
}

// Helper to calculate days together
function calculateDaysTogether(createdAt: string): number {
  const createdDate = new Date(createdAt);
  const diffTime = Math.abs(Date.now() - createdDate.getTime());
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

questionsRouter.get('/today', (req: Request, res: Response) => {
  try {
    const userId = Number(req.query.userId);
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'userId is required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(404).json({ ok: false, error: 'Пользователь еще не состоит в паре' });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Пара не найдена' });
    }

    const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;
    let partner: any = null;
    if (partnerId) {
      partner = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(partnerId);
    }

    const freeCount = (db.prepare("SELECT COUNT(*) as count FROM questions WHERE pack_id = 'daily_free'").get() as any).count || 20;
    const todayDay = toMoscowDateStr(Date.now());

    const loadCurrentState = (idxOverride: number) => {
      const customQ = db.prepare(`
        SELECT * FROM custom_questions
        WHERE pair_id = ? AND status = 'active'
        ORDER BY id ASC LIMIT 1
      `).get(pair.id) as any;

      let currentQ: any = null;
      if (customQ) {
        currentQ = {
          id: -customQ.id,
          pack_id: 'custom_secret',
          pack_title: '💌 Секретный вопрос от партнера',
          question_text: customQ.question_text,
          order_num: idxOverride,
          is_custom: true,
        };
      } else {
        const dueScheduled = db.prepare(`
          SELECT * FROM custom_questions WHERE pair_id = ? AND status = 'scheduled' ORDER BY id ASC LIMIT 1
        `).get(pair.id) as any;
        if (dueScheduled && (!dueScheduled.scheduled_for || dueScheduled.scheduled_for <= todayDay)) {
          db.prepare(`UPDATE custom_questions SET status = 'active' WHERE id = ?`).run(dueScheduled.id);
          return loadCurrentState(idxOverride);
        }

        const shuffled = getShuffledOrderNums(pair.id, freeCount);
        const effectiveIndex = shuffled[((idxOverride - 1) % shuffled.length + shuffled.length) % shuffled.length];
        let q = db.prepare(`
          SELECT q.id, q.pack_id, q.question_text, q.order_num, p.title as pack_title, p.icon as pack_icon
          FROM questions q
          JOIN question_packs p ON q.pack_id = p.id
          WHERE q.pack_id = 'daily_free' AND q.order_num = ?
        `).get(effectiveIndex) as any;

        if (q && effectiveIndex !== idxOverride) {
          const shuffledAns = db.prepare('SELECT id FROM answers WHERE pair_id = ? AND question_id = ? LIMIT 1').get(pair.id, q.id);
          if (!shuffledAns) {
            const legacyQ = db.prepare(`
              SELECT q.id, q.pack_id, q.question_text, q.order_num, p.title as pack_title, p.icon as pack_icon
              FROM questions q
              JOIN question_packs p ON q.pack_id = p.id
              WHERE q.pack_id = 'daily_free' AND q.order_num = ?
            `).get(idxOverride) as any;
            if (legacyQ) {
              const legacyAns = db.prepare('SELECT created_at FROM answers WHERE pair_id = ? AND question_id = ?').all(pair.id, legacyQ.id) as any[];
              if (legacyAns.some((a) => toMoscowDateStr(a.created_at) === todayDay)) {
                q = legacyQ;
              }
            }
          }
        }

        currentQ = q || db.prepare(`
          SELECT q.id, q.pack_id, q.question_text, q.order_num, p.title as pack_title, p.icon as pack_icon
          FROM questions q
          JOIN question_packs p ON q.pack_id = p.id
          WHERE q.pack_id = 'daily_free'
          ORDER BY q.order_num ASC LIMIT 1
        `).get();
      }

      if (!currentQ) return null;

      const myRow = db.prepare(`
        SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?
      `).get(pair.id, currentQ.id, user.id) as any;

      let partnerRow: any = null;
      if (partnerId) {
        partnerRow = db.prepare(`
          SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?
        `).get(pair.id, currentQ.id, partnerId) as any;
      }

      return { customQ, currentQ, myRow, partnerRow };
    };

    let activeIndex = pair.current_question_index || 1;
    let state = loadCurrentState(activeIndex);

    for (let step = 0; step < 5 && state && state.myRow && state.partnerRow; step++) {
      const latestTs = state.myRow.created_at > state.partnerRow.created_at
        ? state.myRow.created_at
        : state.partnerRow.created_at;
      const latestDay = toMoscowDateStr(latestTs);
      if (latestDay && latestDay < todayDay) {
        if (state.customQ) {
          db.prepare(`UPDATE custom_questions SET status = 'completed' WHERE id = ?`).run(state.customQ.id);
        } else {
          activeIndex += 1;
          db.prepare('UPDATE pairs SET current_question_index = ? WHERE id = ?').run(activeIndex, pair.id);
        }
        state = loadCurrentState(activeIndex);
      } else {
        break;
      }
    }

    if (!state || !state.currentQ) {
      return res.status(404).json({ ok: false, error: 'Вопросы не найдены' });
    }

    const currentQuestion = state.currentQ;
    const myAnswer = state.myRow ? state.myRow.answer_text : null;
    const partnerAnswered = Boolean(state.partnerRow);
    const isRevealed = Boolean(myAnswer && partnerAnswered);
    const partnerAnswer = isRevealed ? state.partnerRow.answer_text : null;

    // Stats
    const daysTogether = calculateDaysTogether(pair.relationship_start_date || pair.created_at);
    const allPairAnswers = db.prepare('SELECT * FROM answers WHERE pair_id = ?').all(pair.id) as any[];
    const pairRecoveries = db.prepare('SELECT * FROM streak_recoveries WHERE pair_id = ?').all(pair.id) as any[];
    const totalAnswered = new Set(allPairAnswers.map((a) => a.question_id)).size;
    const streakInfo = computeStreakStatus(allPairAnswers, user.id, partnerId, pairRecoveries);

    const scheduledCustom = db.prepare(`
      SELECT question_text, scheduled_for FROM custom_questions
      WHERE pair_id = ? AND status = 'scheduled' AND creator_user_id = ?
      ORDER BY id ASC LIMIT 1
    `).get(pair.id, user.id) as any;

    res.json({
      ok: true,
      question: currentQuestion,
      myAnswer,
      partnerAnswered,
      partnerAnswer,
      isRevealed,
      partnerReaction: isRevealed ? (state.partnerRow?.reaction || null) : null,
      myReaction: isRevealed ? (state.myRow?.reaction || null) : null,
      myRating: isRevealed ? (state.myRow?.rating || null) : null,
      pendingCustomQuestion: scheduledCustom
        ? { questionText: scheduledCustom.question_text, scheduledFor: scheduledCustom.scheduled_for }
        : null,
      streak: streakInfo.streak,
      recoverableStreak: streakInfo.recoverableStreak,
      missedDaysCount: streakInfo.missedDays.length,
      recoveriesLeft: streakInfo.recoveriesLeft,
      frozenDays: streakInfo.frozenDays,
      daysTogether,
      totalAnswered,
      partner,
      pairIndex: activeIndex,
    });

  } catch (err: any) {
    console.error('Get today question error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

questionsRouter.post('/recover-streak', async (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId);
    if (!userId) return res.status(400).json({ ok: false, error: 'userId required' });
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair ? (pair.user1_id === user.id ? pair.user2_id : pair.user1_id) : null;
    if (!partnerId) return res.status(400).json({ ok: false, error: 'Партнер еще не подключен' });

    const allPairAnswers = db.prepare('SELECT * FROM answers WHERE pair_id = ?').all(pair.id) as any[];
    const pairRecoveries = db.prepare('SELECT * FROM streak_recoveries WHERE pair_id = ?').all(pair.id) as any[];
    const status = computeStreakStatus(allPairAnswers, user.id, partnerId, pairRecoveries);

    if (status.streak > 0 || !status.missedDays.length || status.recoverableStreak < 1) {
      return res.status(400).json({ ok: false, error: 'Серия не требует восстановления' });
    }
    if (status.missedDays.length > status.recoveriesLeft) {
      return res.status(400).json({ ok: false, error: 'Недостаточно восстановлений в этом месяце' });
    }

    const monthKey = toMoscowDateStr(Date.now()).slice(0, 7);
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO streak_recoveries (id, pair_id, recovered_day, month_key, used_by_user_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const dayStr of status.missedDays) {
      stmt.run(`${pair.id}_${dayStr}`, pair.id, dayStr, monthKey, user.id);
    }

    const newLeft = status.recoveriesLeft - status.missedDays.length;
    await sendTelegramNotification(
      partnerId,
      `🧊 <b>${escapeHtml(user.first_name)} восстановил(а) вашу серию (${status.recoverableStreak} дн.)!</b>\n\nИспользовано заморозок: ${status.missedDays.length}. Осталось в этом месяце: ${newLeft}/3 ❄️`
    );

    res.json({
      ok: true,
      streak: status.recoverableStreak,
      recoveriesLeft: newLeft,
      frozenDays: [...status.frozenDays, ...status.missedDays],
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

questionsRouter.post('/answer', async (req: Request, res: Response) => {
  try {
    const { userId, questionId, answerText } = req.body;
    if (!userId || questionId === undefined || !answerText?.trim()) {
      return res.status(400).json({ ok: false, error: 'Необходимо указать текст ответа' });
    }
    if (answerText.trim().length > 400) {
      return res.status(400).json({ ok: false, error: 'Ответ не должен превышать 400 символов' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пара не найдена' });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Пара не найдена' });
    }

    const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;

    // Upsert answer (disallow editing once both partners have answered)
    const existing = db.prepare(`
      SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?
    `).get(pair.id, questionId, user.id) as any;

    let partnerAnswerRow: any = null;
    if (partnerId) {
      partnerAnswerRow = db.prepare(`
        SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?
      `).get(pair.id, questionId, partnerId) as any;
    }

    if (existing && partnerAnswerRow) {
      return res.status(400).json({ ok: false, error: 'Нельзя изменить ответ после раскрытия' });
    }

    if (existing) {
      db.prepare(`
        UPDATE answers SET answer_text = ?, created_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(answerText.trim(), existing.id);
    } else {
      const answerId = 'ans_' + crypto.randomUUID();
      db.prepare(`
        INSERT INTO answers (id, pair_id, question_id, user_id, answer_text)
        VALUES (?, ?, ?, ?, ?)
      `).run(answerId, pair.id, questionId, user.id, answerText.trim());
    }

    const partnerAnswered = Boolean(partnerAnswerRow);
    const isRevealed = partnerAnswered;
    const isMatch = Boolean(
      isRevealed &&
      partnerAnswerRow.answer_text.trim().toLowerCase() === answerText.trim().toLowerCase()
    );

    // Send notifications
    if (partnerId) {
      if (isMatch) {
        const matchMsg = `💞 <b>100% СОВПАДЕНИЕ!</b> ❤️❤️❤️\n\nВы ответили абсолютно одинаково («${escapeHtml(answerText.trim())}»)! Настоящая телепатия 💖✨`;
        await sendTelegramNotification(partnerId, matchMsg);
        await sendTelegramNotification(user.id, matchMsg);
      } else if (isRevealed) {
        await sendTelegramNotification(
          partnerId,
          `✨ <b>Магия сработала!</b>\n\n${escapeHtml(user.first_name)} только что ответил(а) на вопрос дня! Оба ответа готовы — заходи смотреть результаты! 🥂`
        );
        await sendTelegramNotification(
          user.id,
          `✨ <b>Оба ответа готовы!</b>\n\nВы оба ответили на вопрос дня! Заходи смотреть результаты! 🥂`
        );
      } else if (!existing) {
        await sendTelegramNotification(
          partnerId,
          `🤫 <b>Твоя половинка уже ответила!</b>\n\n${escapeHtml(user.first_name)} оставил(а) свой тайный ответ. Напиши свой, чтобы сорвать замок и прочитать! 🔒`
        );
      }
    }

    res.json({
      ok: true,
      myAnswer: answerText.trim(),
      partnerAnswered,
      isRevealed,
      isMatch,
      partnerAnswer: isRevealed ? partnerAnswerRow.answer_text : null,
    });
  } catch (err: any) {
    console.error('Submit answer error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Nudge partner with Telegram notification
questionsRouter.post('/nudge', async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair ? (pair.user1_id === user.id ? pair.user2_id : pair.user1_id) : null;
    if (!partnerId) {
      return res.status(400).json({ ok: false, error: 'Партнер еще не подключен' });
    }
    await sendTelegramNotification(
      partnerId,
      `💌 <b>${escapeHtml(user.first_name)} ждёт твоего ответа!</b>\n\nЗайди в Two Us и ответь на Вопрос Дня, чтобы вы оба увидели ответы друг друга 🔒✨`
    );
    res.json({ ok: true, message: 'Напоминание отправлено партнеру!' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Marathon mode: Unlock next question right now (or finish active custom question)
questionsRouter.post('/marathon', (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }

    const activeCustom = db.prepare(`
      SELECT id FROM custom_questions WHERE pair_id = ? AND status = 'active' ORDER BY id ASC LIMIT 1
    `).get(user.pair_id) as any;

    if (activeCustom) {
      db.prepare(`UPDATE custom_questions SET status = 'completed' WHERE id = ?`).run(activeCustom.id);
    } else {
      db.prepare('UPDATE pairs SET current_question_index = current_question_index + 1 WHERE id = ?')
        .run(user.pair_id);
    }

    res.json({ ok: true, message: 'Следующий вопрос успешно открыт!' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// React to partner's answer
questionsRouter.post('/react', async (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId);
    const questionId = Number(req.body?.questionId);
    const reaction = String(req.body?.reaction || '');
    if (!userId || !questionId || !ALLOWED_REACTIONS.includes(reaction)) {
      return res.status(400).json({ ok: false, error: 'Недопустимая реакция' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair ? (pair.user1_id === user.id ? pair.user2_id : pair.user1_id) : null;
    if (!partnerId) {
      return res.status(400).json({ ok: false, error: 'Партнер еще не подключен' });
    }

    const myAns = db.prepare('SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?')
      .get(pair.id, questionId, user.id) as any;
    const partnerAns = db.prepare('SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?')
      .get(pair.id, questionId, partnerId) as any;

    if (!myAns || !partnerAns) {
      return res.status(400).json({ ok: false, error: 'Реакция доступна только после раскрытия обоих ответов' });
    }

    if (partnerAns.reaction === reaction) {
      return res.json({ ok: true, reaction, skipped: true });
    }

    if (partnerAns.reaction_msg_id) {
      await deleteTelegramMessage(partnerId, partnerAns.reaction_msg_id);
    }

    const sentMsgId = await sendTelegramNotification(
      partnerId,
      `✨ <b>${escapeHtml(user.first_name)} отреагировал(а) на твой ответ: ${reaction}</b>\n\nЗагляни в Two Us!`
    );

    db.prepare('UPDATE answers SET reaction = ?, reaction_msg_id = ? WHERE id = ?')
      .run(reaction, sentMsgId, partnerAns.id);

    res.json({ ok: true, reaction });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// CS-style roulette spin for thematic packs (1 free demo spin per pair+pack, or unanswered spin for purchased)
questionsRouter.post('/pack-spin', (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId);
    const packId = String(req.body?.packId || '');
    if (!userId || !packId) {
      return res.status(400).json({ ok: false, error: 'userId and packId required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }

    const packRow = db.prepare('SELECT * FROM question_packs WHERE id = ?').get(packId) as any;
    const packQuestions = db.prepare('SELECT * FROM questions WHERE pack_id = ? ORDER BY order_num ASC').all(packId) as any[];
    if (!packQuestions.length) {
      return res.status(404).json({ ok: false, error: 'Вопросы не найдены' });
    }

    const formatQ = (q: any) => ({
      id: q.id,
      pack_id: q.pack_id,
      pack_title: packRow?.title || 'Тематический пак',
      pack_icon: packRow?.icon || 'Sparkles',
      question_text: q.question_text,
      order_num: q.order_num,
    });

    const purchase = db.prepare('SELECT id FROM purchases WHERE pair_id = ? AND item_id = ?').get(user.pair_id, packId) as any;

    if (!purchase) {
      const spinId = `${user.pair_id}_${packId}`;
      const existingSpin = db.prepare('SELECT * FROM pack_spins WHERE id = ?').get(spinId) as any;
      if (existingSpin) {
        const demoQ = packQuestions.find((q) => q.id === existingSpin.demo_question_id) || packQuestions[0];
        return res.json({
          ok: true,
          isDemo: true,
          alreadySpun: true,
          allCompleted: false,
          question: formatQ(demoQ),
          reelItems: [],
        });
      }

      const chosenQ = packQuestions[Math.floor(Math.random() * packQuestions.length)];
      db.prepare(`
        INSERT INTO pack_spins (id, pair_id, pack_id, demo_question_id, spun_by_user_id)
        VALUES (?, ?, ?, ?, ?)
      `).run(spinId, user.pair_id, packId, chosenQ.id, user.id);

      return res.json({
        ok: true,
        isDemo: true,
        alreadySpun: false,
        allCompleted: false,
        question: formatQ(chosenQ),
        reelItems: buildReelItems(packQuestions, chosenQ),
      });
    }

    const pairAnswers = db.prepare('SELECT * FROM answers WHERE pair_id = ?').all(user.pair_id) as any[];
    const unanswered = packQuestions.filter((q) =>
      !pairAnswers.some((a) => a.question_id === q.id && a.user_id === user.id)
    );

    if (!unanswered.length) {
      return res.json({
        ok: true,
        isDemo: false,
        alreadySpun: false,
        allCompleted: true,
        question: null,
        reelItems: [],
      });
    }

    const chosenQ = unanswered[Math.floor(Math.random() * unanswered.length)];
    return res.json({
      ok: true,
      isDemo: false,
      alreadySpun: false,
      allCompleted: false,
      question: formatQ(chosenQ),
      reelItems: buildReelItems(packQuestions, chosenQ),
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Get question from a purchased thematic pack (or spun demo question)
questionsRouter.get('/pack/:packId', (req: Request, res: Response) => {
  try {
    const userId = Number(req.query.userId);
    const packId = String(req.params.packId || '');
    const orderNum = Number(req.query.orderNum || 0);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }

    const purchase = db.prepare('SELECT id FROM purchases WHERE pair_id = ? AND item_id = ?').get(user.pair_id, packId) as any;
    const spinId = `${user.pair_id}_${packId}`;
    const existingSpin = !purchase ? db.prepare('SELECT * FROM pack_spins WHERE id = ?').get(spinId) as any : null;
    if (!purchase && !existingSpin) {
      return res.status(403).json({ ok: false, error: 'Этот пак ещё не открыт' });
    }

    const packRow = db.prepare('SELECT * FROM question_packs WHERE id = ?').get(packId) as any;
    const packQuestions = db.prepare('SELECT * FROM questions WHERE pack_id = ? ORDER BY order_num ASC').all(packId) as any[];
    if (!packQuestions.length) {
      return res.status(404).json({ ok: false, error: 'Вопросы не найдены' });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair ? (pair.user1_id === user.id ? pair.user2_id : pair.user1_id) : null;
    const pairAnswers = db.prepare('SELECT * FROM answers WHERE pair_id = ?').all(user.pair_id) as any[];

    let targetQ = packQuestions[0];
    if (!purchase && existingSpin) {
      targetQ = packQuestions.find((q) => q.id === existingSpin.demo_question_id) || packQuestions[0];
    } else if (orderNum >= 1 && orderNum <= packQuestions.length) {
      targetQ = packQuestions[orderNum - 1];
    } else {
      targetQ = packQuestions.find((q) => !pairAnswers.some((a) => a.question_id === q.id && a.user_id === user.id)) || packQuestions[0];
    }

    const myAns = pairAnswers.find((a) => a.question_id === targetQ.id && a.user_id === user.id);
    const partnerAns = partnerId ? pairAnswers.find((a) => a.question_id === targetQ.id && a.user_id === partnerId) : null;
    const myAnswer = myAns ? myAns.answer_text : null;
    const partnerAnswered = Boolean(partnerAns);
    const isRevealed = Boolean(myAnswer && partnerAnswered);

    res.json({
      ok: true,
      question: {
        id: targetQ.id,
        pack_id: targetQ.pack_id,
        pack_title: packRow?.title || 'Тематический пак',
        pack_icon: packRow?.icon || 'Sparkles',
        question_text: targetQ.question_text,
        order_num: targetQ.order_num,
      },
      totalInPack: packQuestions.length,
      isPurchased: Boolean(purchase),
      myAnswer,
      partnerAnswered,
      isRevealed,
      partnerAnswer: isRevealed ? partnerAns.answer_text : null,
      partnerReaction: isRevealed ? (partnerAns.reaction || null) : null,
      myReaction: isRevealed ? (myAns?.reaction || null) : null,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Rate question interest (1-10) after both answers revealed
questionsRouter.post('/rate', (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId);
    const questionId = Number(req.body?.questionId);
    const rating = Number(req.body?.rating);
    if (!userId || !questionId || !Number.isInteger(rating) || rating < 1 || rating > 10) {
      return res.status(400).json({ ok: false, error: 'Оценка должна быть от 1 до 10' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair ? (pair.user1_id === user.id ? pair.user2_id : pair.user1_id) : null;

    const myAns = db.prepare('SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?').get(pair.id, questionId, user.id) as any;
    const partnerAns = partnerId ? db.prepare('SELECT * FROM answers WHERE pair_id = ? AND question_id = ? AND user_id = ?').get(pair.id, questionId, partnerId) as any : null;
    if (!myAns || !partnerAns) {
      return res.status(400).json({ ok: false, error: 'Оценить вопрос можно после раскрытия обоих ответов' });
    }
    db.prepare('UPDATE answers SET rating = ? WHERE id = ?').run(rating, myAns.id);
    res.json({ ok: true, rating });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Custom secret question from user (immediate if today has 0 answers, else scheduled for tomorrow)
questionsRouter.post('/custom', async (req: Request, res: Response) => {
  try {
    const { userId, questionText } = req.body;
    if (!userId || !questionText?.trim()) {
      return res.status(400).json({ ok: false, error: 'Вопрос не может быть пустым' });
    }
    if (questionText.trim().length > 200) {
      return res.status(400).json({ ok: false, error: 'Вопрос не должен превышать 200 символов' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Пользователь не в паре' });
    }

    const todayStr = toMoscowDateStr(Date.now());
    const pairAnswersToday = (db.prepare('SELECT created_at FROM answers WHERE pair_id = ?').all(user.pair_id) as any[])
      .filter((a) => toMoscowDateStr(a.created_at) === todayStr);
    const hasAnyAnswerToday = pairAnswersToday.length > 0;
    const tomorrowStr = getTomorrowMoscowDateStr(Date.now());
    const status = hasAnyAnswerToday ? 'scheduled' : 'active';
    const scheduledFor = hasAnyAnswerToday ? tomorrowStr : null;

    db.prepare(`
      INSERT INTO custom_questions (pair_id, creator_user_id, question_text, status, scheduled_for)
      VALUES (?, ?, ?, ?, ?)
    `).run(user.pair_id, user.id, questionText.trim(), status, scheduledFor);

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;

    if (partnerId && !hasAnyAnswerToday) {
      await sendTelegramNotification(
        partnerId,
        `💌 <b>Секретный вопрос!</b>\n\n${escapeHtml(user.first_name)} задал(а) тебе личный вопрос со слепым ответом! Зайди в приложение, чтобы ответить! 🔒`
      );
    }

    res.json({
      ok: true,
      scheduledFor,
      message: hasAnyAnswerToday
        ? 'Сегодня уже есть ответ — ваш тайный вопрос появится завтра!'
        : 'Секретный вопрос уже активен на сегодня!',
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Archive (Книга воспоминаний)
questionsRouter.get('/archive', (req: Request, res: Response) => {
  try {
    const userId = Number(req.query.userId);
    const search = (req.query.q as string) || '';
    const packFilter = (req.query.pack as string) || '';

    if (!userId) {
      return res.status(400).json({ ok: false, error: 'userId is required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.json({ ok: true, items: [] });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
    if (!pair) {
      return res.json({ ok: true, items: [] });
    }

    const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;

    // Get all answered questions for this pair
    const rows = db.prepare(`
      SELECT 
        q.id as question_id,
        q.pack_id,
        q.order_num,
        q.question_text,
        p.title as pack_title,
        p.icon as pack_icon,
        a1.answer_text as my_answer,
        a1.created_at as my_answer_date,
        a2.answer_text as partner_answer,
        a2.created_at as partner_answer_date
      FROM questions q
      JOIN question_packs p ON q.pack_id = p.id
      LEFT JOIN answers a1 ON a1.question_id = q.id AND a1.pair_id = ? AND a1.user_id = ?
      LEFT JOIN answers a2 ON a2.question_id = q.id AND a2.pair_id = ? AND a2.user_id = ?
      WHERE a1.id IS NOT NULL OR a2.id IS NOT NULL
      ORDER BY COALESCE(a1.created_at, a2.created_at) DESC
    `).all(pair.id, user.id, pair.id, partnerId || -1) as any[];

    // Filter by search and pack if provided
    let filtered = rows;
    if (packFilter && packFilter !== 'all') {
      filtered = filtered.filter(item => item.pack_id === packFilter);
    }
    if (search.trim()) {
      const qLower = search.toLowerCase();
      filtered = filtered.filter(
        item =>
          item.question_text.toLowerCase().includes(qLower) ||
          (item.my_answer && item.my_answer.toLowerCase().includes(qLower)) ||
          (item.partner_answer && item.partner_answer.toLowerCase().includes(qLower))
      );
    }

    res.json({
      ok: true,
      items: filtered,
    });
  } catch (err: any) {
    console.error('Archive query error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
