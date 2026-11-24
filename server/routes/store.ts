import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { createTelegramInvoiceLink } from '../telegram.js';

export const storeRouter = Router();

export const STORE_ITEMS_CONFIG = [
  {
    id: 'spicy_18',
    itemType: 'pack',
    title: '18+ и близость',
    description: '30 откровенных тем: скрытые фантазии, триггеры влечения, чувственность и страсть.',
    starsAmount: 25,
    approxUsd: '~$0.5',
    icon: 'Flame',
    badge: 'HOT',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'psychology_deep',
    itemType: 'pack',
    title: 'Психология и уязвимость',
    description: '25 глубоких тем: безопасная близость, триггеры, бережное примирение и снятие масок.',
    starsAmount: 20,
    approxUsd: '~$0.4',
    icon: 'HeartHandshake',
    badge: 'Глубокое',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'future_values',
    itemType: 'pack',
    title: 'Планы и ценности',
    description: '25 тем о будущем: совместный бюджет, дом мечты, дети, карьера и жизненные ориентиры.',
    starsAmount: 15,
    approxUsd: '~$0.3',
    icon: 'Compass',
    badge: 'Важное',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'memories_early',
    itemType: 'pack',
    title: 'Первые свидания',
    description: '20 тем ностальгии: первые бабочки в животе, тайные мысли тех дней и забавные неловкости.',
    starsAmount: 10,
    approxUsd: '~$0.2',
    icon: 'History',
    badge: 'Ностальгия',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'fun_quirks',
    itemType: 'pack',
    title: 'Быт и юмор',
    description: '20 забавных тем: домашние мемы, смешные споры за одеяло, привычки и лёгкий смех.',
    starsAmount: 10,
    approxUsd: '~$0.2',
    icon: 'Smile',
    badge: 'Юмор',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'marathon',
    itemType: 'marathon',
    title: 'Следующий вопрос',
    description: 'Снятие таймера: открывает новый вопрос прямо сейчас, не дожидаясь следующего вечера.',
    starsAmount: 15,
    approxUsd: '~$0.3',
    icon: 'Zap',
    badge: 'Без ожидания',
    color: 'from-neutral-800 to-neutral-900',
  },
  {
    id: 'custom_question',
    itemType: 'custom_question',
    title: 'Тайный вопрос',
    description: 'Задайте свой персональный вопрос партнеру под видом вопроса дня со слепым взаимным ответом.',
    starsAmount: 20,
    approxUsd: '~$0.4',
    icon: 'Lock',
    badge: 'Персональное',
    color: 'from-neutral-800 to-neutral-900',
  },
];

storeRouter.get('/items', (req: Request, res: Response) => {
  try {
    const userId = Number(req.query.userId);
    let purchasedItemIds = new Set<string>();

    if (userId) {
      const user = db.prepare('SELECT pair_id FROM users WHERE id = ?').get(userId) as any;
      if (user && user.pair_id) {
        const rows = db.prepare(`
          SELECT item_type, item_id FROM purchases WHERE pair_id = ?
        `).all(user.pair_id) as any[];

        rows.forEach(r => {
          if (r.item_type === 'pack' && r.item_id) {
            purchasedItemIds.add(r.item_id);
          }
        });
      }
    }

    const items = STORE_ITEMS_CONFIG.map(item => ({
      ...item,
      isPurchased: item.itemType === 'pack' ? purchasedItemIds.has(item.id) : false,
    }));

    res.json({ ok: true, items });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

storeRouter.post('/create-invoice', async (req: Request, res: Response) => {
  try {
    const { userId, itemId, itemType } = req.body;
    if (!userId || !itemId) {
      return res.status(400).json({ ok: false, error: 'userId and itemId are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Сначала подключите половинку' });
    }

    const itemConfig = STORE_ITEMS_CONFIG.find(i => i.id === itemId);
    if (!itemConfig) {
      return res.status(404).json({ ok: false, error: 'Товар не найден' });
    }

    const payload = JSON.stringify({
      userId: user.id,
      pairId: user.pair_id,
      itemType: itemType || itemConfig.itemType,
      itemId: itemConfig.id,
      starsAmount: itemConfig.starsAmount,
      nonce: crypto.randomUUID(),
    });

    const invoiceResult = await createTelegramInvoiceLink({
      title: itemConfig.title,
      description: itemConfig.description,
      payload,
      starsAmount: itemConfig.starsAmount,
    });

    if (!invoiceResult.ok) {
      return res.status(500).json({ ok: false, error: invoiceResult.error });
    }

    res.json({
      ok: true,
      invoiceLink: invoiceResult.invoiceLink,
      starsAmount: itemConfig.starsAmount,
    });
  } catch (err: any) {
    console.error('Create invoice error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Mock purchase for web preview / dev testing mode
storeRouter.post('/mock-purchase', (req: Request, res: Response) => {
  try {
    const { userId, itemId, itemType } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user || !user.pair_id) {
      return res.status(400).json({ ok: false, error: 'Сначала подключите половинку' });
    }

    const itemConfig = STORE_ITEMS_CONFIG.find(i => i.id === itemId);
    const amount = itemConfig ? itemConfig.starsAmount : 50;

    const purchaseId = 'pur_' + crypto.randomUUID();
    db.prepare(`
      INSERT INTO purchases (id, user_id, pair_id, item_type, item_id, stars_amount, telegram_charge_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      purchaseId,
      user.id,
      user.pair_id,
      itemType || itemConfig?.itemType || 'pack',
      itemId,
      amount,
      'mock_charge_' + Date.now()
    );

    if (itemType === 'marathon' || itemId === 'marathon') {
      db.prepare('UPDATE pairs SET current_question_index = current_question_index + 1 WHERE id = ?')
        .run(user.pair_id);
    }

    res.json({
      ok: true,
      success: true,
      message: `Покупка «${itemConfig?.title || itemId}» успешно активирована!`,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
