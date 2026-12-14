import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';
import { computeStreak, escapeHtml, getMoscowHour, toMoscowDateStr } from '../../tgcloud/lib/security.js';

export const adminRouter = Router();

// Middleware: verify admin caller
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const userId = Number(req.body?.userId || req.query?.userId);
  if (!userId) {
    return res.status(401).json({ ok: false, error: 'Unauthorized: userId required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const isAdmin = Boolean(user && (
    (user.id === 1211235294 && user.username && user.username.toLowerCase() === 'trubik1') ||
    (config.isDev && user.id === 1001)
  ));

  if (!isAdmin) {
    return res.status(403).json({ ok: false, error: 'Forbidden: Admin access only' });
  }

  next();
}

adminRouter.use(requireAdmin);

// 1. Get admin stats & pair info
adminRouter.get('/stats', (req: Request, res: Response) => {
  try {
    const totalUsers = (db.prepare('SELECT count(*) as count FROM users').get() as any).count;
    const totalPairs = (db.prepare('SELECT count(*) as count FROM pairs').get() as any).count;
    const totalAnswers = (db.prepare('SELECT count(*) as count FROM answers').get() as any).count;
    const pairs = db.prepare('SELECT * FROM pairs ORDER BY created_at DESC LIMIT 10').all() as any[];
    const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 10').all();

    const allPairs = db.prepare('SELECT * FROM pairs').all() as any[];
    const allAnswers = db.prepare('SELECT * FROM answers').all() as any[];
    const allPurchases = db.prepare('SELECT * FROM purchases').all() as any[];
    const todayStr = toMoscowDateStr(Date.now());

    const todayUsersByPair = new Map<string, Set<number>>();
    for (const a of allAnswers) {
      if (toMoscowDateStr(a.created_at) === todayStr) {
        if (!todayUsersByPair.has(a.pair_id)) todayUsersByPair.set(a.pair_id, new Set());
        todayUsersByPair.get(a.pair_id)!.add(a.user_id);
      }
    }

    const activeTodayPairs = todayUsersByPair.size;
    let pendingPairsCount = 0;
    for (const p of allPairs) {
      if (p.user2_id && (todayUsersByPair.get(p.id)?.size || 0) === 1) {
        pendingPairsCount += 1;
      }
    }

    let totalStarsEarned = 0;
    const packCounts = new Map<string, number>();
    for (const pur of allPurchases) {
      const stars = Number(pur.stars_amount || 0);
      if (stars > 0) totalStarsEarned += stars;
      if (pur.item_type === 'pack' && pur.item_id) {
        packCounts.set(pur.item_id, (packCounts.get(pur.item_id) || 0) + 1);
      }
    }
    const topPacks = Array.from(packCounts.entries())
      .map(([packId, count]) => ({ packId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const allQuestions = db.prepare('SELECT id, question_text FROM questions').all() as any[];
    const questionTextMap = new Map(allQuestions.map((q) => [q.id, q.question_text]));
    const ratingStats = new Map<number, { sum: number; count: number }>();
    let totalRatings = 0;
    for (const a of allAnswers) {
      const r = Number(a.rating);
      if (Number.isInteger(r) && r >= 1 && r <= 10) {
        totalRatings += 1;
        const cur = ratingStats.get(a.question_id) || { sum: 0, count: 0 };
        cur.sum += r;
        cur.count += 1;
        ratingStats.set(a.question_id, cur);
      }
    }
    const aggregatedRatings = Array.from(ratingStats.entries()).map(([questionId, st]) => ({
      questionId,
      questionText: questionTextMap.get(questionId) || `Вопрос #${questionId}`,
      avgRating: Number((st.sum / st.count).toFixed(1)),
      count: st.count,
    }));
    const topRatedQuestions = [...aggregatedRatings]
      .sort((a, b) => b.avgRating - a.avgRating || b.count - a.count)
      .slice(0, 5);
    const lowestRatedQuestions = [...aggregatedRatings]
      .sort((a, b) => a.avgRating - b.avgRating || b.count - a.count)
      .slice(0, 5);

    res.json({
      ok: true,
      stats: { totalUsers, totalPairs, totalAnswers },
      analytics: {
        activeTodayPairs,
        pendingPairsCount,
        totalStarsEarned,
        topPacks,
        questionRatings: {
          totalRatings,
          topRatedQuestions,
          lowestRatedQuestions,
        },
      },
      pairs,
      users,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. Set question order index for pair
adminRouter.post('/set-question', (req: Request, res: Response) => {
  try {
    const { pairId, questionIndex } = req.body;
    if (!pairId || !questionIndex) {
      return res.status(400).json({ ok: false, error: 'pairId and questionIndex required' });
    }

    db.prepare('UPDATE pairs SET current_question_index = ? WHERE id = ?').run(Number(questionIndex), pairId);
    res.json({ ok: true, message: `Вопрос переключен на #${questionIndex}` });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 3. Reset answers for current question
adminRouter.post('/reset-answers', (req: Request, res: Response) => {
  try {
    const { pairId, questionId, targetUserId } = req.body;
    if (!pairId) {
      return res.status(400).json({ ok: false, error: 'pairId required' });
    }

    if (targetUserId) {
      db.prepare('DELETE FROM answers WHERE pair_id = ? AND user_id = ?').run(pairId, Number(targetUserId));
    } else if (questionId) {
      db.prepare('DELETE FROM answers WHERE pair_id = ? AND question_id = ?').run(pairId, Number(questionId));
    } else {
      db.prepare('DELETE FROM answers WHERE pair_id = ?').run(pairId);
    }

    res.json({ ok: true, message: 'Ответы успешно сброшены' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 4. Force reveal (open answers even if one person hasn't answered)
adminRouter.post('/force-reveal', (req: Request, res: Response) => {
  try {
    const { pairId, questionId } = req.body;
    if (!pairId || !questionId) {
      return res.status(400).json({ ok: false, error: 'pairId and questionId required' });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;
    if (!pair) return res.status(404).json({ ok: false, error: 'Пара не найдена' });

    // If partner hasn't answered, insert placeholder answer
    const existing = db.prepare('SELECT * FROM answers WHERE pair_id = ? AND question_id = ?').all(pairId, questionId) as any[];
    const userIds = [pair.user1_id, pair.user2_id].filter(Boolean);

    for (const uId of userIds) {
      if (!existing.some(a => a.user_id === uId)) {
        db.prepare(`
          INSERT INTO answers (id, pair_id, question_id, user_id, answer_text)
          VALUES (?, ?, ?, ?, ?)
        `).run('ans_' + crypto.randomUUID(), pairId, questionId, uId, '🔒 [Принудительно раскрыто админом]');
      }
    }

    res.json({ ok: true, message: 'Ответы принудительно раскрыты' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 5. Unlock all packs for testing
adminRouter.post('/unlock-all-packs', (req: Request, res: Response) => {
  try {
    const { pairId, userId } = req.body;
    if (!pairId || !userId) {
      return res.status(400).json({ ok: false, error: 'pairId and userId required' });
    }

    const packs = ['spicy_18', 'psychology_deep', 'future_values', 'memories_early', 'fun_quirks'];
    for (const p of packs) {
      db.prepare(`
        INSERT OR IGNORE INTO purchases (id, user_id, pair_id, item_type, item_id, stars_amount)
        VALUES (?, ?, ?, 'pack', ?, 0)
      `).run('admin_unlock_' + p + '_' + pairId, userId, pairId, p);
    }

    res.json({ ok: true, message: 'Все 5 тематических паков разблокированы' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 6. Reset pair / unlink
adminRouter.post('/reset-pair', (req: Request, res: Response) => {
  try {
    const { pairId } = req.body;
    if (!pairId) {
      return res.status(400).json({ ok: false, error: 'pairId required' });
    }

    db.prepare('DELETE FROM answers WHERE pair_id = ?').run(pairId);
    db.prepare('DELETE FROM custom_questions WHERE pair_id = ?').run(pairId);
    db.prepare('DELETE FROM purchases WHERE pair_id = ?').run(pairId);
    db.prepare('DELETE FROM streak_recoveries WHERE pair_id = ?').run(pairId);
    db.prepare('UPDATE users SET pair_id = NULL WHERE pair_id = ?').run(pairId);
    db.prepare('DELETE FROM pairs WHERE id = ?').run(pairId);

    res.json({ ok: true, message: 'Пара полностью расформирована, аккаунты свободны' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 7. Test heart effect notification
adminRouter.post('/test-effect', async (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId || req.query?.userId);
    await sendTelegramNotification(
      userId,
      '💖 <b>Тест анимации сердца!</b>\n\nВот так выглядят уведомления в чате бота ✨'
    );
    res.json({ ok: true, message: 'Тестовое сообщение отправлено в чат!' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 8. Send daily reminders to non-answered users with notifications enabled
adminRouter.post('/send-daily-reminders', async (_req: Request, res: Response) => {
  try {
    const allUsers = db.prepare('SELECT * FROM users').all() as any[];
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const allPairs = db.prepare('SELECT * FROM pairs').all() as any[];
    const allAnswers = db.prepare('SELECT * FROM answers').all() as any[];
    const todayStr = toMoscowDateStr(Date.now());

    const answeredToday = new Set<string>();
    for (const a of allAnswers) {
      if (toMoscowDateStr(a.created_at) === todayStr) {
        answeredToday.add(`${a.pair_id}:${a.user_id}`);
      }
    }

    let sentCount = 0;
    for (const p of allPairs) {
      if (!p.user2_id) continue;
      for (const uid of [p.user1_id, p.user2_id]) {
        const u = userMap.get(uid);
        if (!u || uid === 1001) continue;
        if (u.notifications_enabled === 0 || u.notifications_enabled === false) continue;
        if (answeredToday.has(`${p.id}:${uid}`)) continue;

        await sendTelegramNotification(
          uid,
          '✨ <b>Вопрос дня ждёт вас!</b>\n\nЗайди в Two Us и ответь на сегодняшний вопрос для вашей пары 🌙'
        );
        sentCount += 1;
      }
    }

    res.json({ ok: true, sentCount, message: `Отправлено напоминаний: ${sentCount}` });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 9. Smart scheduled reminders (cron-driven)
adminRouter.post('/run-scheduled-reminders', async (req: Request, res: Response) => {
  try {
    const nowMs = typeof req.body?.nowMs === 'number' ? req.body.nowMs : Date.now();
    const todayStr = toMoscowDateStr(nowMs);
    const moscowHour = getMoscowHour(nowMs);

    const allUsers = db.prepare('SELECT * FROM users').all() as any[];
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const allPairs = db.prepare('SELECT * FROM pairs').all() as any[];
    const allAnswers = db.prepare('SELECT * FROM answers').all() as any[];
    const allRecoveries = db.prepare('SELECT pair_id, recovered_day FROM streak_recoveries').all() as any[];

    const answersByPair = new Map<string, any[]>();
    for (const a of allAnswers) {
      if (!answersByPair.has(a.pair_id)) answersByPair.set(a.pair_id, []);
      answersByPair.get(a.pair_id)!.push(a);
    }

    const recoveriesByPair = new Map<string, string[]>();
    for (const r of allRecoveries) {
      if (!recoveriesByPair.has(r.pair_id)) recoveriesByPair.set(r.pair_id, []);
      if (r.recovered_day) recoveriesByPair.get(r.pair_id)!.push(r.recovered_day);
    }

    let partnerNudges = 0;
    let slotReminders = 0;
    let streakWarnings = 0;

    const canNotify = (uid: number | null) => {
      if (!uid || uid === 1001) return false;
      const u = userMap.get(uid);
      return Boolean(u && u.notifications_enabled !== false && u.notifications_enabled !== 0);
    };

    for (const p of allPairs) {
      if (!p.user2_id) continue;
      const pairAnswers = answersByPair.get(p.id) || [];
      const todayPairAnswers = pairAnswers.filter((a) => toMoscowDateStr(a.created_at) === todayStr);
      const u1Answered = todayPairAnswers.some((a) => a.user_id === p.user1_id);
      const u2Answered = todayPairAnswers.some((a) => a.user_id === p.user2_id);

      if ((u1Answered && !u2Answered) || (!u1Answered && u2Answered)) {
        if (moscowHour >= 9 && moscowHour <= 22 && todayPairAnswers.length > 0) {
          const firstAnsMs = Math.min(...todayPairAnswers.map((a) => new Date(a.created_at).getTime()));
          const elapsedSinceFirst = nowMs - firstAnsMs;
          const lastAutoMs = p.last_auto_reminder_at ? new Date(p.last_auto_reminder_at).getTime() : 0;
          const elapsedSinceLastAuto = nowMs - lastAutoMs;

          if (elapsedSinceFirst >= 2 * 60 * 60 * 1000 && (!p.last_auto_reminder_at || elapsedSinceLastAuto >= 110 * 60 * 1000)) {
            const targetId = u1Answered ? p.user2_id : p.user1_id;
            const answeredUser = userMap.get(u1Answered ? p.user1_id : p.user2_id);
            if (canNotify(targetId)) {
              await sendTelegramNotification(
                targetId,
                `⏰ <b>${escapeHtml(answeredUser?.first_name || 'Партнёр')} уже ответил(а) на вопрос дня!</b>\n\nЗайди в Two Us и ответь — тогда откроются оба ответа 💬`
              );
              partnerNudges += 1;
            }
            db.prepare('UPDATE pairs SET last_auto_reminder_at = ? WHERE id = ?').run(new Date(nowMs).toISOString(), p.id);
          }
        }
      }

      if (!u1Answered && !u2Answered && (moscowHour === 13 || moscowHour === 17 || moscowHour === 19)) {
        const slotKey = `${todayStr}:${moscowHour}`;
        if (p.last_slot_reminder_key !== slotKey) {
          for (const uid of [p.user1_id, p.user2_id]) {
            if (canNotify(uid)) {
              await sendTelegramNotification(
                uid,
                '✨ <b>Вопрос дня ждёт вас!</b>\n\nЗайди в Two Us и ответь на сегодняшний вопрос для вашей пары 🌙'
              );
              slotReminders += 1;
            }
          }
          db.prepare('UPDATE pairs SET last_slot_reminder_key = ? WHERE id = ?').run(slotKey, p.id);
        }
      }

      if (!(u1Answered && u2Answered) && moscowHour === 23) {
        const slotKey = `${todayStr}:23`;
        if (p.last_slot_reminder_key !== slotKey) {
          const recoveryDays = recoveriesByPair.get(p.id) || [];
          const streak = computeStreak(pairAnswers, p.user1_id, p.user2_id, nowMs, recoveryDays);
          if (streak >= 1) {
            const targets: number[] = [];
            if (!u1Answered) targets.push(p.user1_id);
            if (!u2Answered) targets.push(p.user2_id);
            for (const uid of targets) {
              if (canNotify(uid)) {
                await sendTelegramNotification(
                  uid,
                  `🔥 <b>Не потеряйте серию ${streak} дн.!</b>\n\nДо конца дня остался час — ответь на вопрос дня, чтобы сохранить серию 💫`
                );
                streakWarnings += 1;
              }
            }
            db.prepare('UPDATE pairs SET last_slot_reminder_key = ? WHERE id = ?').run(slotKey, p.id);
          }
        }
      }
    }

    res.json({ ok: true, moscowHour, partnerNudges, slotReminders, streakWarnings });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 10. Questions manager: list, create, update, delete
adminRouter.get('/questions', (_req: Request, res: Response) => {
  try {
    const allPacks = db.prepare('SELECT * FROM question_packs').all() as any[];
    const packMap = new Map(allPacks.map((p) => [p.id, p]));
    const allQuestions = db.prepare('SELECT * FROM questions ORDER BY pack_id ASC, order_num ASC').all() as any[];
    const allAnswers = db.prepare('SELECT question_id, rating FROM answers').all() as any[];

    const statsByQ = new Map<number, { answerCount: number; ratingSum: number; ratingCount: number }>();
    for (const a of allAnswers) {
      const st = statsByQ.get(a.question_id) || { answerCount: 0, ratingSum: 0, ratingCount: 0 };
      st.answerCount += 1;
      const r = Number(a.rating);
      if (Number.isInteger(r) && r >= 1 && r <= 10) {
        st.ratingSum += r;
        st.ratingCount += 1;
      }
      statsByQ.set(a.question_id, st);
    }

    res.json({
      ok: true,
      packs: allPacks,
      questions: allQuestions.map((q) => {
        const st = statsByQ.get(q.id);
        return {
          ...q,
          pack_title: packMap.get(q.pack_id)?.title || q.pack_id,
          answerCount: st?.answerCount || 0,
          ratingCount: st?.ratingCount || 0,
          avgRating: st && st.ratingCount > 0 ? Number((st.ratingSum / st.ratingCount).toFixed(1)) : null,
        };
      }),
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

adminRouter.post('/create-question', (req: Request, res: Response) => {
  try {
    const { packId, questionText } = req.body;
    const trimmed = questionText?.trim();
    if (!packId || !trimmed) {
      return res.status(400).json({ ok: false, error: 'Укажите пак и текст вопроса' });
    }
    if (trimmed.length > 300) {
      return res.status(400).json({ ok: false, error: 'Вопрос не должен превышать 300 символов' });
    }
    const maxRow = db.prepare('SELECT MAX(order_num) as maxOrder FROM questions WHERE pack_id = ?').get(packId) as any;
    const nextOrder = (maxRow?.maxOrder || 0) + 1;
    const info = db.prepare('INSERT INTO questions (pack_id, question_text, order_num) VALUES (?, ?, ?)').run(packId, trimmed, nextOrder);
    const created = db.prepare('SELECT * FROM questions WHERE id = ?').get(info.lastInsertRowid);
    res.json({ ok: true, question: created, message: `Вопрос #${nextOrder} добавлен` });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

adminRouter.post('/update-question', (req: Request, res: Response) => {
  try {
    const questionId = Number(req.body?.questionId);
    const trimmed = req.body?.questionText?.trim();
    if (!questionId || !trimmed) {
      return res.status(400).json({ ok: false, error: 'Укажите questionId и текст вопроса' });
    }
    if (trimmed.length > 300) {
      return res.status(400).json({ ok: false, error: 'Вопрос не должен превышать 300 символов' });
    }
    const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId);
    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Вопрос не найден' });
    }
    db.prepare('UPDATE questions SET question_text = ? WHERE id = ?').run(trimmed, questionId);
    res.json({ ok: true, message: 'Вопрос обновлён' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

adminRouter.post('/delete-question', (req: Request, res: Response) => {
  try {
    const questionId = Number(req.body?.questionId);
    if (!questionId) {
      return res.status(400).json({ ok: false, error: 'questionId required' });
    }
    const existing = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as any;
    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Вопрос не найден' });
    }
    const ansCount = (db.prepare('SELECT COUNT(*) as cnt FROM answers WHERE question_id = ?').get(questionId) as any).cnt;
    if (ansCount > 0) {
      return res.status(400).json({ ok: false, error: `Нельзя удалить: на вопрос уже есть ответы (${ansCount})` });
    }
    db.prepare('DELETE FROM questions WHERE id = ?').run(questionId);
    const remaining = db.prepare('SELECT id, order_num FROM questions WHERE pack_id = ? ORDER BY order_num ASC').all(existing.pack_id) as any[];
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].order_num !== i + 1) {
        db.prepare('UPDATE questions SET order_num = ? WHERE id = ?').run(i + 1, remaining[i].id);
      }
    }
    res.json({ ok: true, message: 'Вопрос удалён' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
