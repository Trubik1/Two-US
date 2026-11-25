import { api } from 'sdk';
import { db, eq, sql } from 'sdk/db';
import { users, pairs, purchases } from '../schema.js';
import { APP_URL, randomId } from '../lib/helpers.js';

export default async function (message, ctx) {
  const chatId = message.chat.id;

  // 1. Handle Telegram Stars successful payment
  if (message.successful_payment) {
    try {
      const payment = message.successful_payment;
      const payload = JSON.parse(payment.invoice_payload || '{}');

      if (payload.userId && payload.pairId && payload.itemId) {
        await db.insert(purchases).values({
          id: randomId('pur'),
          user_id: Number(payload.userId),
          pair_id: String(payload.pairId),
          item_type: payload.itemType || 'pack',
          item_id: payload.itemId,
          stars_amount: Number(payload.starsAmount || payment.total_amount || 0),
          telegram_charge_id: payment.telegram_payment_charge_id,
          created_at: new Date().toISOString(),
        }).onConflictDoNothing().run();

        if (payload.itemType === 'marathon' || payload.itemId === 'marathon') {
          const pair = await db.select().from(pairs).where(eq(pairs.id, String(payload.pairId))).get();
          if (pair) {
            await db.update(pairs)
              .set({ current_question_index: (pair.current_question_index || 1) + 1 })
              .where(eq(pairs.id, pair.id))
              .run();
          }
        }

        await api.sendMessage({
          chat_id: chatId,
          text: '✨ <b>Оплата прошла успешно!</b>\n\nДоступ уже открыт в приложении. Приятного общения вдвоём 💖',
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]],
          },
        });
      }
    } catch (e) {
      console.error('Payment handling error:', e);
    }
    return;
  }

  // 2. Ensure menu button is configured
  try {
    await api.setChatMenuButton({
      chat_id: chatId,
      menu_button: {
        type: 'web_app',
        text: 'Two Us',
        web_app: { url: APP_URL },
      },
    });
  } catch (e) {
    // best-effort menu button setup
  }

  const text = (message.text || '').trim();

  // 3. Handle invite deep links: /start pair_XXXXXX
  const pairMatch = text.match(/^\/start\s+pair_([A-Za-z0-9]+)/i);
  if (pairMatch) {
    const inviteCode = pairMatch[1].toUpperCase();
    let inviterName = 'Ваша половинка';

    try {
      const pair = await db.select().from(pairs).where(sql`UPPER(${pairs.invite_code}) = ${inviteCode}`).get();
      if (pair) {
        const inviter = await db.select().from(users).where(eq(users.id, pair.user1_id)).get();
        if (inviter?.first_name) inviterName = inviter.first_name;
      }
    } catch (e) {
      // ignore db lookup failure and still open with startParam
    }

    const inviteAppUrl = `${APP_URL}/?tgWebAppStartParam=pair_${inviteCode}`;

    await api.sendMessage({
      chat_id: chatId,
      text: `💖 <b>${inviterName} приглашает тебя в пару в Two Us!</b>\n\nКаждый день один глубокий вопрос для вас двоих со слепыми ответами 🔒\n\nНажмите кнопку ниже, чтобы подтвердить пару и начать:`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: '💖 Принять приглашение',
              web_app: { url: inviteAppUrl },
            },
          ],
        ],
      },
    });
    return;
  }

  // 4. Handle /pair or /help commands
  if (text.startsWith('/help')) {
    await api.sendMessage({
      chat_id: chatId,
      text: `ℹ️ <b>Как работает Two Us?</b>\n\n1. Создайте пару и отправьте ссылку-приглашение партнеру.\n2. Отвечайте на ежедневные вопросы независимо друг от друга.\n3. Ответы скрыты размытием (Blind Reveal), пока не ответят оба 🔒\n4. Вся история сохраняется в вашу личную Книгу воспоминаний.`,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]],
      },
    });
    return;
  }

  // 5. Default welcome message
  await api.sendMessage({
    chat_id: chatId,
    text: `👋 <b>Добро пожаловать в Two Us!</b>\n\nКаждый день один глубокий вопрос для вас двоих со слепыми ответами 🔒✨\n\nОтвет откроется только когда ответят оба партнера.\n\nНажмите кнопку ниже, чтобы открыть приложение:`,
    parse_mode: 'HTML',
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: '✨ Открыть Two Us',
            web_app: { url: APP_URL },
          },
        ],
      ],
    },
  });
}
