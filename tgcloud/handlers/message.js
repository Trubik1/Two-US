import { api } from 'sdk';
import { db, eq, sql } from 'sdk/db';
import { users, pairs, purchases } from '../schema.js';
import { APP_URL, EFFECTS, escapeHtml, randomId } from '../lib/helpers.js';

export default async function (message, ctx) {
  const chatId = message.chat.id;

  // 1. Handle Telegram Stars successful payment
  if (message.successful_payment) {
    try {
      const payment = message.successful_payment;
      const rawPayload = payment.invoice_payload || '';
      let userId, pairId, itemId, itemType;

      if (rawPayload.startsWith('{')) {
        const parsed = JSON.parse(rawPayload);
        userId = parsed.userId;
        pairId = parsed.pairId;
        itemId = parsed.itemId;
        itemType = parsed.itemType;
      } else {
        const parts = rawPayload.split(':');
        userId = parts[0];
        pairId = parts[1];
        itemId = parts[2];
        itemType = itemId === 'marathon' ? 'marathon' : itemId === 'custom_question' ? 'custom_question' : 'pack';
      }

      if (userId && pairId && itemId) {
        const chargeId = payment.telegram_payment_charge_id;
        if (chargeId) {
          const existingCharge = await db.select().from(purchases)
            .where(eq(purchases.telegram_charge_id, chargeId))
            .get();
          if (existingCharge) {
            return;
          }
        }

        await db.insert(purchases).values({
          id: randomId('pur'),
          user_id: Number(userId),
          pair_id: String(pairId),
          item_type: itemType || 'pack',
          item_id: itemId,
          stars_amount: Number(payment.total_amount || 0),
          telegram_charge_id: chargeId,
          created_at: new Date().toISOString(),
        }).onConflictDoNothing({ target: purchases.telegram_charge_id }).run();

        if (itemType === 'marathon' || itemId === 'marathon') {
          const pair = await db.select().from(pairs).where(eq(pairs.id, String(pairId))).get();
          if (pair) {
            await db.update(pairs)
              .set({ current_question_index: (pair.current_question_index || 1) + 1 })
              .where(eq(pairs.id, pair.id))
              .run();
          }
        }

        await api.sendMessage({
          chat_id: chatId,
          text: '✨ <b>Оплата прошла успешно!</b>\n\nДоступ уже открыт для вас двоих. Приятного общения 💖',
          parse_mode: 'HTML',
          message_effect_id: EFFECTS.HEART,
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
        if (pair.user1_id === Number(message.from?.id)) {
          await api.sendMessage({
            chat_id: chatId,
            text: `✨ <b>Это ваша собственная ссылка-приглашение!</b>\n\nПерешлите её партнёру, чтобы он нажал «Принять приглашение» в своём Telegram.`,
            parse_mode: 'HTML',
          });
          return;
        }
        const inviter = await db.select().from(users).where(eq(users.id, pair.user1_id)).get();
        if (inviter?.first_name) inviterName = inviter.first_name;
      }
    } catch (e) {
      // ignore db lookup failure and still open with startParam
    }

    const inviteAppUrl = `${APP_URL}/?tgWebAppStartParam=pair_${inviteCode}`;

    await api.sendMessage({
      chat_id: chatId,
      text: `💖 <b>${escapeHtml(inviterName)} приглашает тебя в пару в Two Us!</b>\n\nКаждый день один глубокий вопрос для вас двоих со слепыми ответами 🔒\n\nНажмите кнопку ниже, чтобы подтвердить пару и начать:`,
      parse_mode: 'HTML',
      message_effect_id: EFFECTS.HEART,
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

  // 4. Handle /paysupport and /support commands
  if (text.startsWith('/paysupport') || text.startsWith('/support')) {
    const body = text.replace(/^\/(pay)?support\s*/i, '').trim();
    if (!body) {
      await api.sendMessage({
        chat_id: chatId,
        text: `💬 <b>Поддержка Two Us</b>\n\nНапишите ваше сообщение прямо сюда в формате:\n<code>/paysupport ваш вопрос</code>\n\nМы ответим вам в ближайшее время. Также все покупки Telegram Stars обрабатываются официально через платёжную систему Telegram.`,
        parse_mode: 'HTML',
      });
      return;
    }

    const fromName = escapeHtml(message.from?.first_name || 'Пользователь');
    const fromUser = message.from?.username ? `@${escapeHtml(message.from.username)}` : `ID ${message.from?.id}`;
    try {
      await api.sendMessage({
        chat_id: 1211235294,
        text: `📩 <b>Обращение в поддержку</b>\nОт: ${fromName} (${fromUser})\n\n${escapeHtml(body)}`,
        parse_mode: 'HTML',
      });
    } catch {}

    await api.sendMessage({
      chat_id: chatId,
      text: '✅ Ваше обращение передано в поддержку! Спасибо за сообщение.',
    });
    return;
  }

  // 5. Handle /help command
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
