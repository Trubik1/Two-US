import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { sendTelegramNotification } from '../telegram.js';

export const adminRouter = Router();

// Middleware: verify admin caller
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const userId = Number(req.body?.userId || req.query?.userId);
  if (!userId) {
    return res.status(401).json({ ok: false, error: 'Unauthorized: userId required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  const isAdmin = user && (
    (user.username && user.username.toLowerCase() === 'trubik1') ||
    user.id === 1001
  );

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
    const pairs = db.prepare('SELECT * FROM pairs ORDER BY created_at DESC LIMIT 10').all();
    const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 10').all();

    res.json({
      ok: true,
      stats: { totalUsers, totalPairs, totalAnswers },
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
