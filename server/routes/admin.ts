import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';
import { toMoscowDateStr } from '../../tgcloud/lib/security.js';

export const adminRouter = Router();

// Middleware: verify admin caller
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const userId = Number(req.body?.userId || req.query?.userId);
  if (!userId) {
    return res.status(401).json({ ok: false, error: 'Unauthorized: userId required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const isAdmin = Boolean(user && (
    user.id === 1211235294 ||
    (user.username && user.username.toLowerCase() === 'trubik1') ||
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

    res.json({
      ok: true,
      stats: { totalUsers, totalPairs, totalAnswers },
      analytics: {
        activeTodayPairs,
        pendingPairsCount,
        totalStarsEarned,
        topPacks,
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
