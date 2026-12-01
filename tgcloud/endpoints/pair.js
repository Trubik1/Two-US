import { EndpointError } from 'sdk';
import { db, eq, and, sql } from 'sdk/db';
import { users, pairs, answers, customQuestions, packSpins } from '../schema.js';
import {
  APP_URL,
  BOT_USERNAME,
  escapeHtml,
  generateInviteCode,
  isValidDateStr,
  randomId,
  sendTelegramNotification,
} from '../lib/helpers.js';

export default async function (input, ctx) {
  const action = input?.action || 'status';
  const callerId = ctx.initData?.user?.id;
  if (!callerId) {
    throw new EndpointError('Unauthorized', { code: 'UNAUTHORIZED' });
  }
  const userId = Number(callerId);

  if (action === 'info') {
    const rawCode = String(input?.inviteCode || '').trim().toUpperCase().replace(/^PAIR_/, '');
    if (!rawCode) throw new EndpointError('Код приглашения не указан', { code: 'BAD_REQUEST' });

    const pair = await db.select().from(pairs).where(sql`UPPER(${pairs.invite_code}) = ${rawCode}`).get();
    if (!pair) throw new EndpointError('Код пары не найден', { code: 'NOT_FOUND' });

    if (pair.user1_id === userId) {
      throw new EndpointError('Это ваш собственный код приглашения — отправьте его партнёру', { code: 'SELF_PAIR' });
    }
    if (pair.user2_id && pair.user2_id !== userId) {
      throw new EndpointError('К этой паре уже подключён другой партнёр', { code: 'ALREADY_PAIRED' });
    }

    const inviter = await db.select().from(users).where(eq(users.id, pair.user1_id)).get();

    return {
      ok: true,
      inviteCode: pair.invite_code,
      relationshipStartDate: pair.relationship_start_date || null,
      inviter: inviter
        ? { first_name: inviter.first_name, photo_url: inviter.photo_url }
        : { first_name: 'Партнёр' },
    };
  }

  if (action === 'status') {
    const pairId = input?.pairId;
    if (!pairId) throw new EndpointError('pairId required', { code: 'BAD_REQUEST' });

    const pair = await db.select().from(pairs).where(eq(pairs.id, pairId)).get();
    if (!pair) throw new EndpointError('Пара не найдена', { code: 'NOT_FOUND' });

    if (pair.user1_id !== userId && pair.user2_id !== userId) {
      throw new EndpointError('Forbidden', { code: 'FORBIDDEN' });
    }

    let partner = null;
    if (pair.user2_id) {
      partner = await db.select().from(users).where(eq(users.id, pair.user2_id)).get();
    }

    return {
      ok: true,
      status: pair.status || (pair.user2_id ? 'accepted' : 'pending'),
      isPaired: Boolean(pair.user2_id),
      partner,
      pair,
    };
  }

  if (action === 'create') {
    const user = await db.select().from(users).where(eq(users.id, userId)).get();
    if (!user) throw new EndpointError('User not found', { code: 'NOT_FOUND' });

    const relationshipStartDate = input?.relationshipStartDate || null;

    if (user.pair_id) {
      const existingPair = await db.select().from(pairs).where(eq(pairs.id, user.pair_id)).get();
      if (existingPair) {
        if (relationshipStartDate && existingPair.relationship_start_date !== relationshipStartDate) {
          await db.update(pairs)
            .set({ relationship_start_date: relationshipStartDate })
            .where(eq(pairs.id, existingPair.id))
            .run();
          existingPair.relationship_start_date = relationshipStartDate;
        }
        return {
          ok: true,
          pair: existingPair,
          inviteCode: existingPair.invite_code,
          botInviteLink: `https://t.me/${BOT_USERNAME}?start=pair_${existingPair.invite_code}`,
          webAppInviteLink: `https://t.me/${BOT_USERNAME}/app?startapp=pair_${existingPair.invite_code}`,
        };
      }
    }

    // Reuse any existing pending pair created by this user to avoid duplicates on concurrent mounts
    const existingPending = await db.select().from(pairs).where(eq(pairs.user1_id, userId)).all();
    const pendingMatch = existingPending.find((p) => !p.user2_id);
    if (pendingMatch) {
      await db.update(users).set({ pair_id: pendingMatch.id }).where(eq(users.id, userId)).run();
      return {
        ok: true,
        pair: pendingMatch,
        inviteCode: pendingMatch.invite_code,
        botInviteLink: `https://t.me/${BOT_USERNAME}?start=pair_${pendingMatch.invite_code}`,
        webAppInviteLink: `https://t.me/${BOT_USERNAME}/app?startapp=pair_${pendingMatch.invite_code}`,
      };
    }

    const pairId = randomId('pair');
    const inviteCode = generateInviteCode();

    await db.insert(pairs).values({
      id: pairId,
      user1_id: userId,
      user2_id: null,
      invite_code: inviteCode,
      status: 'pending',
      relationship_start_date: relationshipStartDate,
      days_together: 1,
      current_question_index: 1,
      created_at: new Date().toISOString(),
    }).run();

    await db.update(users).set({ pair_id: pairId }).where(eq(users.id, userId)).run();

    const pair = await db.select().from(pairs).where(eq(pairs.id, pairId)).get();
    return {
      ok: true,
      pair,
      inviteCode,
      botInviteLink: `https://t.me/${BOT_USERNAME}?start=pair_${inviteCode}`,
      webAppInviteLink: `https://t.me/${BOT_USERNAME}/app?startapp=pair_${inviteCode}`,
    };
  }

  if (action === 'join') {
    const rawCode = String(input?.inviteCode || '').trim().toUpperCase().replace(/^PAIR_/, '');
    if (!rawCode) throw new EndpointError('Укажите пригласительный код', { code: 'BAD_REQUEST' });

    const pair = await db.select().from(pairs).where(sql`UPPER(${pairs.invite_code}) = ${rawCode}`).get();
    if (!pair) throw new EndpointError('Пригласительный код не найден или устарел', { code: 'NOT_FOUND' });

    if (pair.user1_id === userId) {
      throw new EndpointError('Вы не можете создать пару с самим собой', { code: 'SELF_PAIR' });
    }
    if (pair.user2_id && pair.user2_id !== userId) {
      throw new EndpointError('К этой паре уже подключен другой партнер', { code: 'ALREADY_PAIRED' });
    }

    const joiningUser = await db.select().from(users).where(eq(users.id, userId)).get();
    if (joiningUser?.pair_id && joiningUser.pair_id !== pair.id) {
      const existingPair = await db.select().from(pairs).where(eq(pairs.id, joiningUser.pair_id)).get();
      if (existingPair) {
        if (existingPair.user2_id) {
          throw new EndpointError('Вы уже состоите в паре. Сначала разорвите текущую связь в настройках', { code: 'USER_ALREADY_PAIRED' });
        }
        await db.delete(pairs).where(eq(pairs.id, existingPair.id)).run();
      }
    }

    const finalStartDate = input?.relationshipStartDate || pair.relationship_start_date || null;
    if (finalStartDate && !isValidDateStr(finalStartDate)) {
      throw new EndpointError('Некорректный формат даты (YYYY-MM-DD)', { code: 'BAD_DATE' });
    }

    const upd = await db.update(pairs)
      .set({
        user2_id: userId,
        status: 'accepted',
        relationship_start_date: finalStartDate,
      })
      .where(and(eq(pairs.id, pair.id), sql`(${pairs.user2_id} IS NULL OR ${pairs.user2_id} = ${userId})`))
      .run();

    if (!upd.rowsAffected) {
      throw new EndpointError('К этой паре уже подключен другой партнер', { code: 'ALREADY_PAIRED' });
    }

    await db.update(users).set({ pair_id: pair.id }).where(eq(users.id, userId)).run();

    const updatedPair = await db.select().from(pairs).where(eq(pairs.id, pair.id)).get();
    const partner = await db.select().from(users).where(eq(users.id, pair.user1_id)).get();
    const currentUser = await db.select().from(users).where(eq(users.id, userId)).get();

    await sendTelegramNotification(
      pair.user1_id,
      `💖 <b>Поздравляем! Ваша пара подтверждена!</b>\n\n${escapeHtml(currentUser?.first_name || 'Ваш партнер')} принял(а) приглашение. Теперь у вас общее пространство вопросов дня со слепыми ответами 🔒✨`,
      {
        inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]],
      }
    );

    return {
      ok: true,
      pair: updatedPair,
      partner,
    };
  }

  if (action === 'update_date') {
    const { pairId, relationshipStartDate } = input || {};
    if (!pairId || !relationshipStartDate) {
      throw new EndpointError('pairId and relationshipStartDate required', { code: 'BAD_REQUEST' });
    }
    if (!isValidDateStr(relationshipStartDate)) {
      throw new EndpointError('Некорректный формат даты (YYYY-MM-DD)', { code: 'BAD_DATE' });
    }

    const existingPair = await db.select().from(pairs).where(eq(pairs.id, pairId)).get();
    if (!existingPair || (existingPair.user1_id !== userId && existingPair.user2_id !== userId)) {
      throw new EndpointError('Forbidden', { code: 'FORBIDDEN' });
    }

    await db.update(pairs)
      .set({ relationship_start_date: relationshipStartDate })
      .where(eq(pairs.id, pairId))
      .run();

    const updatedPair = await db.select().from(pairs).where(eq(pairs.id, pairId)).get();
    return { ok: true, pair: updatedPair };
  }

  if (action === 'unlink') {
    const user = await db.select().from(users).where(eq(users.id, userId)).get();
    if (!user || !user.pair_id) {
      throw new EndpointError('Вы не состоите в паре', { code: 'NOT_PAIRED' });
    }

    const pair = await db.select().from(pairs).where(eq(pairs.id, user.pair_id)).get();
    if (pair) {
      const otherId = pair.user1_id === userId ? pair.user2_id : pair.user1_id;
      if (otherId) {
        await db.update(users).set({ pair_id: null }).where(eq(users.id, otherId)).run();
        await sendTelegramNotification(otherId, '⚠️ Ваш партнер отключил совместное пространство пары.');
      }
      await db.delete(answers).where(eq(answers.pair_id, pair.id)).run();
      await db.delete(customQuestions).where(eq(customQuestions.pair_id, pair.id)).run();
      await db.delete(packSpins).where(eq(packSpins.pair_id, pair.id)).run();
      await db.delete(pairs).where(eq(pairs.id, pair.id)).run();
    }

    await db.update(users).set({ pair_id: null }).where(eq(users.id, userId)).run();
    return { ok: true, message: 'Пара успешно расформирована' };
  }

  throw new EndpointError('Unknown pair action', { code: 'UNKNOWN_ACTION' });
}
