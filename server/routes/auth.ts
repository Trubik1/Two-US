import { Router, Request, Response } from 'express';
import { db } from '../db.js';
import { config } from '../config.js';
import { validateTelegramInitData, TelegramUserData } from '../telegram.js';

export const authRouter = Router();

authRouter.post('/notifications', (req: Request, res: Response) => {
  try {
    const { userId, enabled } = req.body;
    if (!userId) return res.status(400).json({ ok: false, error: 'userId required' });
    db.prepare('UPDATE users SET notifications_enabled = ? WHERE id = ?').run(enabled ? 1 : 0, Number(userId));
    res.json({ ok: true, notifications_enabled: Boolean(enabled) });
  } catch (err: any) {
    console.error('Toggle notifications error:', err);
    res.status(500).json({ ok: false, error: 'Внутренняя ошибка сервера' });
  }
});

authRouter.post('/delete-account', (req: Request, res: Response) => {
  try {
    const userId = Number(req.body?.userId);
    if (!userId) return res.status(400).json({ ok: false, error: 'userId required' });
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (existing?.pair_id) {
      db.prepare('DELETE FROM answers WHERE pair_id = ?').run(existing.pair_id);
      db.prepare('DELETE FROM custom_questions WHERE pair_id = ?').run(existing.pair_id);
      db.prepare('DELETE FROM pack_spins WHERE pair_id = ?').run(existing.pair_id);
      db.prepare('DELETE FROM purchases WHERE pair_id = ?').run(existing.pair_id);
      db.prepare('UPDATE users SET pair_id = NULL WHERE pair_id = ?').run(existing.pair_id);
      db.prepare('DELETE FROM pairs WHERE id = ?').run(existing.pair_id);
    }
    db.prepare('DELETE FROM answers WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    res.json({ ok: true, deleted: true });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: 'Внутренняя ошибка сервера' });
  }
});

authRouter.post('/', (req: Request, res: Response) => {
  try {
    const { initData, devUserId, devName, devUsername } = req.body;

    let userData: TelegramUserData | undefined;

    if (initData) {
      const validation = validateTelegramInitData(initData);
      if (validation.isValid && validation.user) {
        userData = validation.user;
      }
    }

    if (!config.isDev && !userData) {
      return res.status(401).json({ ok: false, error: 'Unauthorized: valid Telegram initData required' });
    }

    // Allow dev login override ONLY in development/test mode
    if (!userData && config.isDev && devUserId) {
      userData = {
        id: Number(devUserId),
        first_name: devName || `User_${devUserId}`,
        username: devUsername || `user_${devUserId}`,
        photo_url: `https://api.dicebear.com/7.x/notionists/svg?seed=${devName || devUserId}&backgroundColor=f8eff3`,
      };
    }

    if (!userData && config.isDev) {
      userData = {
        id: 1001,
        first_name: 'Артём',
        username: 'artem_dev',
        photo_url: 'https://api.dicebear.com/7.x/notionists/svg?seed=Artem&backgroundColor=f8eff3',
      };
    }

    if (!userData) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }

    // Upsert user into DB
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userData.id) as any;
    if (!existing) {
      db.prepare(`
        INSERT INTO users (id, first_name, last_name, username, photo_url)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        userData.id,
        userData.first_name,
        userData.last_name || null,
        userData.username || null,
        userData.photo_url || null
      );
    } else {
      db.prepare(`
        UPDATE users
        SET first_name = ?, last_name = ?, username = ?, photo_url = ?
        WHERE id = ?
      `).run(
        userData.first_name,
        userData.last_name || null,
        userData.username || null,
        userData.photo_url || null,
        userData.id
      );
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userData.id) as any;

    let pair: any = null;
    let partner: any = null;

    if (user.pair_id) {
      pair = db.prepare('SELECT * FROM pairs WHERE id = ?').get(user.pair_id);
      if (pair) {
        const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;
        if (partnerId) {
          partner = db.prepare('SELECT id, first_name, username, photo_url FROM users WHERE id = ?').get(partnerId);
        }
      }
    }

    const isAdmin = Boolean(
      (user.id === 1211235294 && user.username && user.username.toLowerCase() === 'trubik1') ||
      (config.isDev && user.id === 1001)
    );

    res.json({
      ok: true,
      user: {
        ...user,
        is_admin: isAdmin,
      },
      pair,
      partner,
      isAdmin,
    });
  } catch (err: any) {
    console.error('Auth route error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});
