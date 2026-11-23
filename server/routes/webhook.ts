import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { config } from '../config.js';
import { sendTelegramNotification } from '../telegram.js';

export const webhookRouter = Router();

webhookRouter.post('/telegram', async (req: Request, res: Response) => {
  try {
    const update = req.body;
    if (!update) {
      return res.sendStatus(200);
    }

    // 1. Handle pre_checkout_query (Stars payment validation)
    if (update.pre_checkout_query) {
      const pcq = update.pre_checkout_query;
      if (config.telegramBotToken) {
        await fetch(`https://api.telegram.org/bot${config.telegramBotToken}/answerPreCheckoutQuery`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pre_checkout_query_id: pcq.id,
            ok: true,
          }),
        });
      }
      return res.sendStatus(200);
    }

    // 2. Handle successful_payment
    if (update.message?.successful_payment) {
      const payment = update.message.successful_payment;
      const from = update.message.from;
      let payloadData: any = {};
      try {
        payloadData = JSON.parse(payment.invoice_payload);
      } catch (e) {
        console.warn('Could not parse invoice payload JSON', payment.invoice_payload);
      }

      const purchaseId = 'pur_' + crypto.randomUUID();
      const userId = payloadData.userId || from.id;
      const pairId = payloadData.pairId;
      const itemType = payloadData.itemType || 'pack';
      const itemId = payloadData.itemId || 'unknown';
      const starsAmount = payment.total_amount;
      const chargeId = payment.telegram_payment_charge_id;

      if (pairId) {
        db.prepare(`
          INSERT INTO purchases (id, user_id, pair_id, item_type, item_id, stars_amount, telegram_charge_id)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(purchaseId, userId, pairId, itemType, itemId, starsAmount, chargeId);

        if (itemType === 'marathon') {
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
