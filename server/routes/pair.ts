import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';

export const pairRouter = Router();

// Helper to generate a 6-character clean alphanumeric invite code
function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
}

pairRouter.post('/create', (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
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

    const pairId = 'pair_' + crypto.randomUUID();
    const inviteCode = generateInviteCode();

    db.prepare(`
      INSERT INTO pairs (id, user1_id, invite_code, days_together, current_question_index)
      VALUES (?, ?, ?, 1, 1)
    `).run(pairId, userId, inviteCode);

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

pairRouter.post('/join', async (req: Request, res: Response) => {
  try {
    const { userId, inviteCode } = req.body;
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

    // Link user2
    db.prepare('UPDATE pairs SET user2_id = ? WHERE id = ?').run(Number(userId), pair.id);
    db.prepare('UPDATE users SET pair_id = ? WHERE id = ?').run(pair.id, Number(userId));

    const updatedPair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(pair.id) as any;
    const partner = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(pair.user1_id) as any;
    const currentUser = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(Number(userId)) as any;

    // Send push notification to user1
    await sendTelegramNotification(
      pair.user1_id,
      `❤️ <b>Ваша пара соединена!</b>\n\n${currentUser.first_name} присоединился(лась) к вашему общему пространству в «Двое: Вопрос Дня».\n\nЗаходите ответить на первый вопрос дня! 💌`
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

// Demo / Dev helper to reset or unlink pair
pairRouter.post('/unlink', (req: Request, res: Response) => {
  try {
    const { userId } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (user && user.pair_id) {
      db.prepare('UPDATE users SET pair_id = NULL WHERE pair_id = ?').run(user.pair_id);
      db.prepare('DELETE FROM pairs WHERE id = ?').run(user.pair_id);
    }
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
