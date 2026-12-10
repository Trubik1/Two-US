import { EndpointError } from 'sdk';
import { db, eq, and, desc, asc } from 'sdk/db';
import { users, pairs, answers, purchases, questions, questionPacks, streakRecoveries } from '../schema.js';
import { APP_URL, isAdminUser, randomId, sendTelegramNotification, EFFECTS, toMoscowDateStr, getMoscowHour, computeStreak, escapeHtml } from '../lib/helpers.js';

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

    const allQuestions = await db.select().from(questions).all();
    const questionTextMap = new Map(allQuestions.map((q) => [q.id, q.question_text]));
    const ratingStats = new Map();
    let totalRatings = 0;
    for (const a of allAnswers) {
      const r = Number(a.rating);
      if (Number.isInteger(r) && r >= 1 && r <= 10) {
        totalRatings += 1;
        const cur = ratingStats.get(a.question_id) || { sum: 0, count: 0 };
        cur.sum += r;
        cur.count += 1;
        ratingStats.set(a.question_id, cur);
      }
    }
    const aggregatedRatings = Array.from(ratingStats.entries()).map(([questionId, st]) => ({
      questionId,
      questionText: questionTextMap.get(questionId) || `Вопрос #${questionId}`,
      avgRating: Number((st.sum / st.count).toFixed(1)),
      count: st.count,
    }));
    const topRatedQuestions = [...aggregatedRatings]
      .sort((a, b) => b.avgRating - a.avgRating || b.count - a.count)
      .slice(0, 5);
    const lowestRatedQuestions = [...aggregatedRatings]
      .sort((a, b) => a.avgRating - b.avgRating || b.count - a.count)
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
        questionRatings: {
          totalRatings,
          topRatedQuestions,
          lowestRatedQuestions,
        },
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

  if (action === 'run_scheduled_reminders') {
    const nowMs = Date.now();
    const todayStr = toMoscowDateStr(nowMs);
    const moscowHour = getMoscowHour(nowMs);

    const allUsers = await db.select().from(users).all();
    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const allPairs = await db.select().from(pairs).all();
    const allAnswers = await db.select().from(answers).all();

    const answersByPair = new Map();
    for (const a of allAnswers) {
      if (!answersByPair.has(a.pair_id)) answersByPair.set(a.pair_id, []);
      answersByPair.get(a.pair_id).push(a);
    }

    let partnerNudges = 0;
    let slotReminders = 0;
    let streakWarnings = 0;
    const replyMarkup = { inline_keyboard: [[{ text: '💌 Ответить на вопрос', web_app: { url: APP_URL } }]] };

    const canNotify = (uid) => {
      if (!uid || uid === 1001) return false;
      const u = userMap.get(uid);
      return Boolean(u && u.notifications_enabled !== false && u.notifications_enabled !== 0);
    };

    for (const p of allPairs) {
      if (!p.user2_id) continue;
      const pairAnswers = answersByPair.get(p.id) || [];
      const todayPairAnswers = pairAnswers.filter((a) => toMoscowDateStr(a.created_at) === todayStr);
      const u1Answered = todayPairAnswers.some((a) => a.user_id === p.user1_id);
      const u2Answered = todayPairAnswers.some((a) => a.user_id === p.user2_id);

      // Rule A: Every 2h (09:00-22:59 MSK) strictly ONLY when 1 partner answered & >= 2h elapsed
      if ((u1Answered && !u2Answered) || (!u1Answered && u2Answered)) {
        if (moscowHour >= 9 && moscowHour <= 22 && todayPairAnswers.length > 0) {
          const firstAnsMs = Math.min(...todayPairAnswers.map((a) => new Date(a.created_at).getTime()));
          const elapsedSinceFirst = nowMs - firstAnsMs;
          const lastAutoMs = p.last_auto_reminder_at ? new Date(p.last_auto_reminder_at).getTime() : 0;
          const elapsedSinceLastAuto = nowMs - lastAutoMs;

          if (elapsedSinceFirst >= 2 * 60 * 60 * 1000 && (!p.last_auto_reminder_at || elapsedSinceLastAuto >= 110 * 60 * 1000)) {
            const targetId = u1Answered ? p.user2_id : p.user1_id;
            const answeredUser = userMap.get(u1Answered ? p.user1_id : p.user2_id);
            if (canNotify(targetId)) {
              await sendTelegramNotification(
                targetId,
                `⏰ <b>${escapeHtml(answeredUser?.first_name || 'Партнёр')} уже ответил(а) на вопрос дня!</b>\n\nЗайди в Two Us и ответь — тогда откроются оба ответа 💬`,
                replyMarkup
              );
              partnerNudges += 1;
            }
            await db.update(pairs)
              .set({ last_auto_reminder_at: new Date(nowMs).toISOString() })
              .where(eq(pairs.id, p.id))
              .run();
          }
        }
      }

      // Rule B: 13:00 & 19:00 MSK when nobody answered today
      if (!u1Answered && !u2Answered && (moscowHour === 13 || moscowHour === 19)) {
        const slotKey = `${todayStr}:${moscowHour}`;
        if (p.last_slot_reminder_key !== slotKey) {
          for (const uid of [p.user1_id, p.user2_id]) {
            if (canNotify(uid)) {
              await sendTelegramNotification(
                uid,
                '✨ <b>Вопрос дня ждёт вас!</b>\n\nЗайди в Two Us и ответь на сегодняшний вопрос для вашей пары 🌙',
                replyMarkup
              );
              slotReminders += 1;
            }
          }
          await db.update(pairs)
            .set({ last_slot_reminder_key: slotKey })
            .where(eq(pairs.id, p.id))
            .run();
        }
      }

      // Rule C: 23:00 MSK when pair hasn't completed today and streak >= 1
      if (!(u1Answered && u2Answered) && moscowHour === 23) {
        const slotKey = `${todayStr}:23`;
        if (p.last_slot_reminder_key !== slotKey) {
          const streak = computeStreak(pairAnswers, p.user1_id, p.user2_id, nowMs);
          if (streak >= 1) {
            const targets = [];
            if (!u1Answered) targets.push(p.user1_id);
            if (!u2Answered) targets.push(p.user2_id);
            for (const uid of targets) {
              if (canNotify(uid)) {
                await sendTelegramNotification(
                  uid,
                  `🔥 <b>Не потеряйте серию ${streak} дн.!</b>\n\nДо конца дня остался час — ответь на вопрос дня, чтобы сохранить серию 💫`,
                  replyMarkup
                );
                streakWarnings += 1;
              }
            }
            await db.update(pairs)
              .set({ last_slot_reminder_key: slotKey })
              .where(eq(pairs.id, p.id))
              .run();
          }
        }
      }
    }

    return {
      ok: true,
      moscowHour,
      partnerNudges,
      slotReminders,
      streakWarnings,
    };
  }

  if (action === 'list_questions') {
    const allPacks = await db.select().from(questionPacks).all();
    const packMap = new Map(allPacks.map((p) => [p.id, p]));
    const allQuestions = await db.select().from(questions)
      .orderBy(asc(questions.pack_id), asc(questions.order_num))
      .all();
    const allAnswers = await db.select().from(answers).all();

    const statsByQ = new Map();
    for (const a of allAnswers) {
      const st = statsByQ.get(a.question_id) || { answerCount: 0, ratingSum: 0, ratingCount: 0 };
      st.answerCount += 1;
      const r = Number(a.rating);
      if (Number.isInteger(r) && r >= 1 && r <= 10) {
        st.ratingSum += r;
        st.ratingCount += 1;
      }
      statsByQ.set(a.question_id, st);
    }

    return {
      ok: true,
      packs: allPacks,
      questions: allQuestions.map((q) => {
        const st = statsByQ.get(q.id);
        return {
          ...q,
          pack_title: packMap.get(q.pack_id)?.title || q.pack_id,
          answerCount: st?.answerCount || 0,
          ratingCount: st?.ratingCount || 0,
          avgRating: st && st.ratingCount > 0 ? Number((st.ratingSum / st.ratingCount).toFixed(1)) : null,
        };
      }),
    };
  }

  if (action === 'create_question') {
    const packId = input?.packId;
    const questionText = input?.questionText?.trim();
    if (!packId || !questionText) {
      throw new EndpointError('Укажите пак и текст вопроса', { code: 'BAD_REQUEST' });
    }
    if (questionText.length > 300) {
      throw new EndpointError('Вопрос не должен превышать 300 символов', { code: 'TOO_LONG' });
    }
    const existing = await db.select().from(questions)
      .where(eq(questions.pack_id, packId))
      .orderBy(asc(questions.order_num))
      .all();
    const nextOrder = existing.length > 0 ? Math.max(...existing.map((q) => q.order_num)) + 1 : 1;
    const inserted = await db.insert(questions).values({
      pack_id: packId,
      question_text: questionText,
      order_num: nextOrder,
    }).returning().get();

    return { ok: true, question: inserted, message: `Вопрос #${nextOrder} добавлен` };
  }

  if (action === 'update_question') {
    const questionId = Number(input?.questionId);
    const questionText = input?.questionText?.trim();
    if (!questionId || !questionText) {
      throw new EndpointError('Укажите questionId и текст вопроса', { code: 'BAD_REQUEST' });
    }
    if (questionText.length > 300) {
      throw new EndpointError('Вопрос не должен превышать 300 символов', { code: 'TOO_LONG' });
    }
    const existing = await db.select().from(questions).where(eq(questions.id, questionId)).get();
    if (!existing) {
      throw new EndpointError('Вопрос не найден', { code: 'NOT_FOUND' });
    }
    await db.update(questions)
      .set({ question_text: questionText })
      .where(eq(questions.id, questionId))
      .run();
    return { ok: true, message: 'Вопрос обновлён' };
  }

  if (action === 'delete_question') {
    const questionId = Number(input?.questionId);
    if (!questionId) {
      throw new EndpointError('questionId required', { code: 'BAD_REQUEST' });
    }
    const existing = await db.select().from(questions).where(eq(questions.id, questionId)).get();
    if (!existing) {
      throw new EndpointError('Вопрос не найден', { code: 'NOT_FOUND' });
    }
    const ansList = await db.select().from(answers).where(eq(answers.question_id, questionId)).all();
    if (ansList.length > 0) {
      throw new EndpointError(`Нельзя удалить: на вопрос уже есть ответы (${ansList.length})`, { code: 'HAS_ANSWERS' });
    }
    await db.delete(questions).where(eq(questions.id, questionId)).run();
    const remaining = await db.select().from(questions)
      .where(eq(questions.pack_id, existing.pack_id))
      .orderBy(asc(questions.order_num))
      .all();
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i].order_num !== i + 1) {
        await db.update(questions).set({ order_num: i + 1 }).where(eq(questions.id, remaining[i].id)).run();
      }
    }
    return { ok: true, message: 'Вопрос удалён' };
  }

  throw new EndpointError('Unknown admin action', { code: 'UNKNOWN_ACTION' });
}
