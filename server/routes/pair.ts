import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';
import { escapeHtml } from '../../tgcloud/lib/security.js';

export const pairRouter = Router();

// Helper to generate a 6-character clean alphanumeric invite code
function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
}

// 1. Get invite preview info before joining
pairRouter.get('/info/:code', (req: Request, res: Response) => {
  try {
    const rawCode = String(req.params.code || '').trim().toUpperCase().replace(/^PAIR_/, '');
    const callerId = Number(req.query.userId || 0);
    const pair = db.prepare('SELECT * FROM pairs WHERE UPPER(invite_code) = ?').get(rawCode) as any;

    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Код пары не найден' });
    }

    if (callerId && pair.user1_id === callerId) {
      return res.status(400).json({ ok: false, error: 'Это ваш собственный код приглашения — отправьте его партнёру' });
    }
    if (pair.user2_id && (!callerId || pair.user2_id !== callerId)) {
      return res.status(400).json({ ok: false, error: 'К этой паре уже подключён другой партнёр' });
    }

    const inviter = db.prepare('SELECT first_name, photo_url FROM users WHERE id = ?').get(pair.user1_id) as any;

    res.json({
      ok: true,
      inviteCode: pair.invite_code,
      relationshipStartDate: pair.relationship_start_date || null,
      inviter: inviter
        ? { first_name: inviter.first_name, photo_url: inviter.photo_url }
        : { first_name: 'Партнёр' },
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 1.1 Check pair status (for live polling while waiting for partner)
pairRouter.get('/status/:id', (req: Request, res: Response) => {
  try {
    const pairId = String(req.params.id || '');
    const userId = Number(req.query.userId || 0);
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;

    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Пара не найдена' });
    }

    if (!userId || (pair.user1_id !== userId && pair.user2_id !== userId)) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    let partner: any = null;
    if (pair.user2_id) {
      partner = db.prepare('SELECT id, first_name, last_name, username, photo_url FROM users WHERE id = ?').get(pair.user2_id);
    }

    res.json({
      ok: true,
      status: pair.status || (pair.user2_id ? 'accepted' : 'pending'),
      isPaired: Boolean(pair.user2_id),
      partner,
      pair,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. Create pair
pairRouter.post('/create', (req: Request, res: Response) => {
  try {
    const { userId, relationshipStartDate } = req.body;
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'User ID is required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) {
      return res.status(404).json({ ok: false, error: 'User not found' });
    }

    // Check if user already has a pending pair
    if (user.pair_id) {
      const existingPair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id) as any;
      if (existingPair) {
        if (relationshipStartDate && existingPair.relationship_start_date !== relationshipStartDate) {
          db.prepare('UPDATE pairs SET relationship_start_date = ? WHERE id = ?').run(relationshipStartDate, existingPair.id);
          existingPair.relationship_start_date = relationshipStartDate;
        }
        const botUsername = config.telegramBotUsername.replace('@', '');
        return res.json({
          ok: true,
          pair: existingPair,
          inviteCode: existingPair.invite_code,
          botInviteLink: `https://t.me/${botUsername}?start=pair_${existingPair.invite_code}`,
          webAppInviteLink: `https://t.me/${botUsername}/app?startapp=pair_${existingPair.invite_code}`,
        });
      }
    }

    // Reuse any existing pending pair for this user to avoid duplicates
    const existingPending = db.prepare('SELECT * FROM pairs WHERE user1_id = ? AND user2_id IS NULL LIMIT 1').get(userId) as any;
    if (existingPending) {
      db.prepare('UPDATE users SET pair_id = ? WHERE id = ?').run(existingPending.id, userId);
      const botUsername = config.telegramBotUsername.replace('@', '');
      return res.json({
        ok: true,
        pair: existingPending,
        inviteCode: existingPending.invite_code,
        botInviteLink: `https://t.me/${botUsername}?start=pair_${existingPending.invite_code}`,
        webAppInviteLink: `https://t.me/${botUsername}/app?startapp=pair_${existingPending.invite_code}`,
      });
    }

    const pairId = 'pair_' + crypto.randomUUID();
    const inviteCode = generateInviteCode();

    db.prepare(`
      INSERT INTO pairs (id, user1_id, invite_code, status, relationship_start_date, days_together, current_question_index)
      VALUES (?, ?, ?, 'pending', ?, 1, 1)
    `).run(pairId, userId, inviteCode, relationshipStartDate || null);

    db.prepare('UPDATE users SET pair_id = ? WHERE id = ?').run(pairId, userId);

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;
    const botUsername = config.telegramBotUsername.replace('@', '');

    res.json({
      ok: true,
      pair,
      inviteCode,
      botInviteLink: `https://t.me/${botUsername}?start=pair_${inviteCode}`,
      webAppInviteLink: `https://t.me/${botUsername}/app?startapp=pair_${inviteCode}`,
    });
  } catch (err: any) {
    console.error('Pair create error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 3. Join pair with mutual consent
pairRouter.post('/join', async (req: Request, res: Response) => {
  try {
    const { userId, inviteCode, relationshipStartDate } = req.body;
    if (!userId || !inviteCode) {
      return res.status(400).json({ ok: false, error: 'User ID and inviteCode are required' });
    }

    const cleanCode = inviteCode.trim().toUpperCase().replace(/^PAIR_/, '');
    const pair = db.prepare('SELECT * FROM pairs WHERE UPPER(invite_code) = ?').get(cleanCode) as any;

    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Пригласительный код не найден или устарел' });
    }

    if (pair.user1_id === Number(userId)) {
      return res.status(400).json({ ok: false, error: 'Вы не можете создать пару с самим собой' });
    }

    if (pair.user2_id && pair.user2_id !== Number(userId)) {
      return res.status(400).json({ ok: false, error: 'К этой паре уже подключен другой партнер' });
    }

    const joiningUser = db.prepare('SELECT pair_id FROM users WHERE id = ?').get(Number(userId)) as any;
    if (joiningUser?.pair_id && joiningUser.pair_id !== pair.id) {
      const existingPair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(joiningUser.pair_id) as any;
      if (existingPair) {
        if (existingPair.user2_id) {
          return res.status(400).json({ ok: false, error: 'Вы уже состоите в паре. Сначала разорвите текущую связь в настройках' });
        }
        db.prepare('DELETE FROM pairs WHERE id = ?').run(existingPair.id);
      }
    }

    const finalStartDate = relationshipStartDate || pair.relationship_start_date || null;
    if (finalStartDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(finalStartDate))) {
      return res.status(400).json({ ok: false, error: 'Некорректный формат даты (YYYY-MM-DD)' });
    }

    // Atomic conditional update to prevent join race condition
    const upd = db.prepare(`
      UPDATE pairs 
      SET user2_id = ?, status = 'accepted', relationship_start_date = ? 
      WHERE id = ? AND (user2_id IS NULL OR user2_id = ?)
    `).run(Number(userId), finalStartDate, pair.id, Number(userId));

    if (!upd.changes) {
      return res.status(400).json({ ok: false, error: 'К этой паре уже подключен другой партнер' });
    }

    db.prepare('UPDATE users SET pair_id = ? WHERE id = ?').run(pair.id, Number(userId));

    const updatedPair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pair.id) as any;
    const partner = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(pair.user1_id) as any;
    const currentUser = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(Number(userId)) as any;

    // Send push notification to user1
    await sendTelegramNotification(
      pair.user1_id,
      `💖 <b>Поздравляем! Ваша пара подтверждена!</b>\n\n${escapeHtml(currentUser.first_name)} принял(а) приглашение. Теперь у вас общее пространство вопросов дня со слепыми ответами 🔒✨`,
      {
        inline_keyboard: [
          [
            {
              text: '✨ Открыть Two Us',
              web_app: { url: config.appUrl },
            },
          ],
        ],
      }
    );

    res.json({
      ok: true,
      pair: updatedPair,
      partner,
    });
  } catch (err: any) {
    console.error('Pair join error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 4. Update relationship start date
pairRouter.post('/update-date', (req: Request, res: Response) => {
  try {
    const { userId, pairId, relationshipStartDate } = req.body;
    if (!pairId || !relationshipStartDate) {
      return res.status(400).json({ ok: false, error: 'pairId and relationshipStartDate are required' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(relationshipStartDate))) {
      return res.status(400).json({ ok: false, error: 'Некорректный формат даты (YYYY-MM-DD)' });
    }

    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;
    if (!pair) {
      return res.status(404).json({ ok: false, error: 'Пара не найдена' });
    }
    if (!userId || (pair.user1_id !== Number(userId) && pair.user2_id !== Number(userId))) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }

    db.prepare('UPDATE pairs SET relationship_start_date = ? WHERE id = ?').run(relationshipStartDate, pairId);
    const updatedPair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;

    res.json({ ok: true, pair: updatedPair });
  } catch (err: any) {
    console.error('Update date error:', err);
    res.status(500).json({ ok: false, error: 'Внутренняя ошибка сервера' });
  }
});

// 5. Unlink pair
pairRouter.post('/unlink', (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ ok: false, error: 'userId is required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(404).json({ ok: false, error: 'User is not in a pair' });
    }

    const pairId = user.pair_id;
    const pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pairId) as any;

    if (pair) {
      const otherUserId = pair.user1_id === userId ? pair.user2_id : pair.user1_id;
      if (otherUserId) {
        db.prepare('UPDATE users SET pair_id = NULL WHERE id = ?').run(otherUserId);
        sendTelegramNotification(
          otherUserId,
          '⚠️ Ваш партнер отключил совместное пространство пары.'
        );
      }
      db.prepare('DELETE FROM answers WHERE pair_id = ?').run(pairId);
      db.prepare('DELETE FROM custom_questions WHERE pair_id = ?').run(pairId);
      db.prepare('DELETE FROM pack_spins WHERE pair_id = ?').run(pairId);
      db.prepare('DELETE FROM pairs WHERE id = ?').run(pairId);
    }

    db.prepare('UPDATE users SET pair_id = NULL WHERE id = ?').run(userId);

    res.json({ ok: true, message: 'Пара успешно расформирована' });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
