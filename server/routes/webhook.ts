import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';
import { STORE_ITEMS_CONFIG } from './store.js';

export const webhookRouter = Router();

function parseInvoicePayload(raw: string): { userId?: number; pairId?: string; itemId?: string; itemType?: string } {
  if (!raw) return {};
  if (raw.startsWith('{')) {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  const [userId, pairId, itemId] = raw.split(':');
  const itemType = itemId === 'marathon' ? 'marathon' : itemId === 'custom_question' ? 'custom_question' : 'pack';
  return { userId: userId ? Number(userId) : undefined, pairId, itemId, itemType };
}

webhookRouter.post('/telegram', async (req: Request, res: Response) => {
  try {
    // Verify Telegram secret token header when configured (or required in production)
    const secretHeader = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (config.telegramWebhookSecret) {
      const a = Buffer.from(secretHeader);
      const b = Buffer.from(config.telegramWebhookSecret);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ ok: false, error: 'Invalid webhook secret token' });
      }
    } else if (!config.isDev) {
      return res.status(401).json({ ok: false, error: 'Webhook secret not configured' });
    }

    const update = req.body;
    if (!update) {
      return res.sendStatus(200);
    }

    // 1. Handle pre_checkout_query (Stars payment validation)
    if (update.pre_checkout_query) {
      const pcq = update.pre_checkout_query;
      const { pairId, itemId } = parseInvoicePayload(String(pcq.invoice_payload || ''));
      const itemConfig = STORE_ITEMS_CONFIG.find((i) => i.id === itemId);
      const pair = pairId ? db.prepare('SELECT id FROM pairs WHERE id = ?').get(pairId) : null;
      const isValid = Boolean(
        pcq.currency === 'XTR' &&
        itemConfig &&
        Number(pcq.total_amount) === Number(itemConfig.starsAmount) &&
        pair
      );

      if (config.telegramBotToken) {
        await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/answerPreCheckoutQuery`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pre_checkout_query_id: pcq.id,
            ok: isValid,
            ...(isValid ? {} : { error_message: 'Товар или пара не найдены' }),
          }),
        });
      }
      return res.sendStatus(200);
    }

    // 2. Handle successful_payment
    if (update.message?.successful_payment) {
      const payment = update.message.successful_payment;
      const from = update.message.from;
      const payloadData = parseInvoicePayload(String(payment.invoice_payload || ''));

      const purchaseId = 'pur_' + crypto.randomUUID();
      const userId = payloadData.userId || from.id;
      const pairId = payloadData.pairId;
      const itemType = payloadData.itemType || 'pack';
      const itemId = payloadData.itemId || 'unknown';
      const starsAmount = payment.total_amount;
      const chargeId = payment.telegram_payment_charge_id;

      if (pairId) {
        if (chargeId) {
          const existing = db.prepare('SELECT id FROM purchases WHERE telegram_charge_id = ?').get(chargeId);
          if (existing) {
            return res.sendStatus(200);
          }
        }

        db.prepare(`
          INSERT INTO purchases (id, user_id, pair_id, item_type, item_id, stars_amount, telegram_charge_id)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(purchaseId, userId, pairId, itemType, itemId, starsAmount, chargeId);

        if (itemType === 'marathon' || itemId === 'marathon') {
          db.prepare('UPDATE pairs SET current_question_index = current_question_index + 1 WHERE id = ?')
            .run(pairId);
        }

        await sendTelegramNotification(
          from.id,
          `⭐ <b>Оплата ${starsAmount} Stars успешна!</b>\n\nТовар активирован для вашей пары. Возвращайтесь в приложение и наслаждайтесь новыми вопросами!`
        );
      }

      return res.sendStatus(200);
    }

    // 3. Handle bot commands (/start, /pair)
    if (update.message?.text) {
      const text = update.message.text.trim();
      const from = update.message.from;

      // Upsert user
      db.prepare(`
        INSERT INTO users (id, first_name, last_name, username)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET first_name = excluded.first_name, username = excluded.username
      `).run(from.id, from.first_name, from.last_name || null, from.username || null);

      if (text.startsWith('/start pair_')) {
        const inviteCode = text.replace('/start pair_', '').trim().toUpperCase();
        const pair = db.prepare('SELECT * FROM pairs WHERE UPPER(invite_code) = ?').get(inviteCode) as any;

        if (pair && pair.user1_id !== from.id && (!pair.user2_id || pair.user2_id === from.id)) {
          db.prepare('UPDATE pairs SET user2_id = ? WHERE id = ?').run(from.id, pair.id);
          db.prepare('UPDATE users SET pair_id = ? WHERE id = ?').run(pair.id, from.id);

          const partner = db.prepare('SELECT first_name FROM users WHERE id = ?').get(pair.user1_id) as any;

          await sendTelegramNotification(
            from.id,
            `💖 <b>Поздравляем! Вы в паре с ${partner?.first_name || 'партнером'}!</b>\n\nТеперь у вас общее пространство вопросов дня со слепыми ответами.`,
            {
              inline_keyboard: [
                [
                  {
                    text: '✨ Открыть «Двое: Вопрос Дня»',
                    web_app: { url: config.appUrl },
                  },
                ],
              ],
            }
          );

          await sendTelegramNotification(
            pair.user1_id,
            `❤️ <b>${from.first_name} принял(а) твое приглашение!</b>\n\nВаша пара теперь соединена! Заходите отвечать на вопрос дня!`,
            {
              inline_keyboard: [
                [
                  {
                    text: '✨ Открыть «Двое»',
                    web_app: { url: config.appUrl },
                  },
                ],
              ],
            }
          );
        } else {
          await sendTelegramNotification(
            from.id,
            'Код приглашения уже использован или недействителен. Попробуйте запросить новую ссылку у партнера.'
          );
        }
      } else if (text === '/start') {
        await sendTelegramNotification(
          from.id,
          `👋 <b>Добро пожаловать в «Двое: Вопрос Дня»!</b>\n\nКаждый вечер один глубокий вопрос для вас двоих с механикой «слепого ответа» (Blind Reveal) — ответ откроется только когда ответят оба 🔒✨\n\nНажмите кнопку ниже, чтобы начать!`,
          {
            inline_keyboard: [
              [
                {
                  text: '💕 Войти в приложение',
                  web_app: { url: config.appUrl },
                },
              ],
            ],
          }
        );
      }
    }

    res.sendStatus(200);
  } catch (err: any) {
    console.error('Webhook error:', err);
    res.sendStatus(500);
  }
});
