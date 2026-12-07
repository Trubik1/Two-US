import { EndpointError } from 'sdk';
import { db, eq, and, desc } from 'sdk/db';
import { users, pairs, answers, purchases, streakRecoveries } from '../schema.js';
import { APP_URL, isAdminUser, randomId, sendTelegramNotification, EFFECTS, toMoscowDateStr } from '../lib/helpers.js';

export default async function (input, ctx) {
  const tgUser = ctx.initData?.user;

  if (!isAdminUser(tgUser)) {
    throw new EndpointError('Forbidden: Admin access only', { code: 'FORBIDDEN' });
  }

  const action = input?.action || 'stats';
  const callerId = Number(tgUser.id);

  if (action === 'stats') {
    // Clean up any leftover local dev test user 1001 if real users exist
    const allUsers = await db.select().from(users).orderBy(desc(users.created_at)).all();
    const realUsers = allUsers.filter((u) => u.id !== 1001);
    const userMap = new Map(realUsers.map((u) => [u.id, u]));

    const allPairs = await db.select().from(pairs).orderBy(desc(pairs.created_at)).all();
    const enrichedPairs = allPairs.map((p) => {
      const u1 = userMap.get(p.user1_id);
      const u2 = p.user2_id ? userMap.get(p.user2_id) : null;
      return {
        ...p,
        user1_display: u1 ? (u1.username ? `@${u1.username}` : u1.first_name) : `user_${p.user1_id}`,
        user2_display: u2 ? (u2.username ? `@${u2.username}` : u2.first_name) : null,
      };
    });

    const allAnswers = await db.select().from(answers).all();
    const allPurchases = await db.select().from(purchases).all();
    const todayStr = toMoscowDateStr(Date.now());

    const todayUsersByPair = new Map();
    for (const a of allAnswers) {
      if (toMoscowDateStr(a.created_at) === todayStr) {
        if (!todayUsersByPair.has(a.pair_id)) todayUsersByPair.set(a.pair_id, new Set());
        todayUsersByPair.get(a.pair_id).add(a.user_id);
      }
    }

    const activeTodayPairs = todayUsersByPair.size;
    let pendingPairsCount = 0;
    for (const p of allPairs) {
      if (p.user2_id && (todayUsersByPair.get(p.id)?.size || 0) === 1) {
        pendingPairsCount += 1;
      }
    }

    let totalStarsEarned = 0;
    const packCounts = new Map();
    for (const pur of allPurchases) {
      const stars = Number(pur.stars_amount || 0);
      if (stars > 0) totalStarsEarned += stars;
      if (pur.item_type === 'pack' && pur.item_id) {
        packCounts.set(pur.item_id, (packCounts.get(pur.item_id) || 0) + 1);
      }
    }
    const topPacks = Array.from(packCounts.entries())
      .map(([packId, count]) => ({ packId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      ok: true,
      stats: {
        totalUsers: realUsers.length,
        totalPairs: allPairs.length,
        totalAnswers: allAnswers.length,
      },
      analytics: {
        activeTodayPairs,
        pendingPairsCount,
        totalStarsEarned,
        topPacks,
      },
      pairs: enrichedPairs,
      users: realUsers,
    };
  }

  if (action === 'cleanup_test_user') {
    await db.delete(users).where(eq(users.id, 1001)).run();
    return { ok: true, message: 'Тестовый пользователь 1001 удалён' };
  }

  if (action === 'set_question') {
    const { pairId, questionIndex } = input || {};
    if (!pairId || !questionIndex) {
      throw new EndpointError('pairId and questionIndex required', { code: 'BAD_REQUEST' });
    }
    await db.update(pairs)
      .set({ current_question_index: Number(questionIndex) })
      .where(eq(pairs.id, pairId))
      .run();

    return { ok: true, message: `Вопрос переключен на #${questionIndex}` };
  }

  if (action === 'reset_answers') {
    const { pairId, questionId, targetUserId } = input || {};
    if (!pairId) {
      throw new EndpointError('pairId required', { code: 'BAD_REQUEST' });
    }

    if (targetUserId) {
      await db.delete(answers)
        .where(and(eq(answers.pair_id, pairId), eq(answers.user_id, Number(targetUserId))))
        .run();
    } else if (questionId) {
      await db.delete(answers)
        .where(and(eq(answers.pair_id, pairId), eq(answers.question_id, Number(questionId))))
        .run();
    } else {
      await db.delete(answers).where(eq(answers.pair_id, pairId)).run();
    }

    return { ok: true, message: 'Ответы успешно сброшены' };
  }

  if (action === 'force_reveal') {
    const { pairId, questionId } = input || {};
    if (!pairId || !questionId) {
      throw new EndpointError('pairId and questionId required', { code: 'BAD_REQUEST' });
    }

    const pair = await db.select().from(pairs).where(eq(pairs.id, pairId)).get();
    if (!pair) throw new EndpointError('Пара не найдена', { code: 'NOT_FOUND' });

    const existing = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pairId), eq(answers.question_id, Number(questionId))))
      .all();

    const userIds = [pair.user1_id, pair.user2_id].filter(Boolean);
    for (const uId of userIds) {
      if (!existing.some((a) => a.user_id === uId)) {
        await db.insert(answers).values({
          id: randomId('ans'),
          pair_id: pairId,
          question_id: Number(questionId),
          user_id: uId,
          answer_text: '🔒 [Принудительно раскрыто админом]',
          created_at: new Date().toISOString(),
        }).run();
      }
    }

    return { ok: true, message: 'Ответы принудительно раскрыты' };
  }

  if (action === 'unlock_all_packs') {
    const { pairId } = input || {};
    if (!pairId) throw new EndpointError('pairId required', { code: 'BAD_REQUEST' });

    const packs = ['spicy_18', 'psychology_deep', 'future_values', 'memories_early', 'fun_quirks'];
    for (const p of packs) {
      await db.insert(purchases).values({
        id: `admin_unlock_${p}_${pairId}`,
        user_id: callerId,
        pair_id: pairId,
        item_type: 'pack',
        item_id: p,
        stars_amount: 0,
        telegram_charge_id: `admin_${p}_${pairId}`,
        created_at: new Date().toISOString(),
      }).onConflictDoNothing().run();
    }

    return { ok: true, message: 'Все 5 тематических паков разблокированы' };
  }

  if (action === 'reset_pair') {
    const { pairId } = input || {};
    if (!pairId) throw new EndpointError('pairId required', { code: 'BAD_REQUEST' });

    await db.delete(answers).where(eq(answers.pair_id, pairId)).run();
    await db.update(users).set({ pair_id: null }).where(eq(users.pair_id, pairId)).run();
    await db.delete(pairs).where(eq(pairs.id, pairId)).run();

    return { ok: true, message: 'Пара полностью расформирована, аккаунты свободны' };
  }

  if (action === 'test_effect') {
    await sendTelegramNotification(
      callerId,
      '💖 <b>Тест анимации сердца!</b>\n\nВот так выглядят уведомления о раскрытии ответов и успешной покупке в чате бота ✨',
      undefined,
      EFFECTS.HEART
    );
    return { ok: true, message: 'Тестовое сообщение с эффектом ❤️ отправлено вам в чат!' };
  }

  if (action === 'send_daily_reminders') {
    const allUsers = await db.select().from(users).all();
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const allPairs = await db.select().from(pairs).all();
    const allAnswers = await db.select().from(answers).all();
    const todayStr = toMoscowDateStr(Date.now());

    const answeredToday = new Set();
    for (const a of allAnswers) {
      if (toMoscowDateStr(a.created_at) === todayStr) {
        answeredToday.add(`${a.pair_id}:${a.user_id}`);
      }
    }

    let sentCount = 0;
    for (const p of allPairs) {
      if (!p.user2_id) continue;
      for (const uid of [p.user1_id, p.user2_id]) {
        const u = userMap.get(uid);
        if (!u || uid === 1001) continue;
        if (u.notifications_enabled === false || u.notifications_enabled === 0) continue;
        if (answeredToday.has(`${p.id}:${uid}`)) continue;

        await sendTelegramNotification(
          uid,
          '✨ <b>Вопрос дня ждёт вас!</b>\n\nЗайди в Two Us и ответь на сегодняшний вопрос для вашей пары 🌙',
          { inline_keyboard: [[{ text: '✨ Ответить сейчас', web_app: { url: APP_URL } }]] }
        );
        sentCount += 1;
      }
    }

    return {
      ok: true,
      sentCount,
      message: `Отправлено напоминаний: ${sentCount}`,
    };
  }

  if (action === 'recover_pair_day') {
    const { pairId, day } = input || {};
    if (!pairId || !day || !/^\d{4}-\d{2}-\d{2}$/.test(String(day))) {
      throw new EndpointError('pairId and day (YYYY-MM-DD) required', { code: 'BAD_REQUEST' });
    }
    const dayStr = String(day);
    await db.insert(streakRecoveries).values({
      id: `${pairId}_${dayStr}`,
      pair_id: String(pairId),
      recovered_day: dayStr,
      month_key: dayStr.slice(0, 7),
      used_by_user_id: callerId,
      created_at: new Date().toISOString(),
    }).onConflictDoNothing().run();

    return { ok: true, message: `День ${dayStr} восстановлен для пары ${pairId}` };
  }

  throw new EndpointError('Unknown admin action', { code: 'UNKNOWN_ACTION' });
}
