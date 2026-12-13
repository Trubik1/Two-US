import { EndpointError } from 'sdk';
import { db, eq, and, asc } from 'sdk/db';
import { users, pairs, questions, questionPacks, answers, customQuestions, purchases, packSpins, streakRecoveries } from '../schema.js';
import { ensureSeeded } from '../lib/seed.js';
import {
  APP_URL,
  ALLOWED_REACTIONS,
  calculateDaysTogether,
  computeStreak,
  computeStreakStatus,
  deleteTelegramMessage,
  escapeHtml,
  getShuffledOrderNums,
  getTomorrowMoscowDateStr,
  randomId,
  sendTelegramNotification,
  toMoscowDateStr,
} from '../lib/helpers.js';

function buildReelItems(pool, winningQ, length = 24, winIndex = 19) {
  const items = [];
  for (let i = 0; i < length; i++) {
    const q = i === winIndex ? winningQ : pool[Math.floor(Math.random() * pool.length)];
    items.push({ id: q.id, question_text: q.question_text, order_num: q.order_num });
  }
  return items;
}

export default async function (input, ctx) {
  await ensureSeeded();

  const action = input?.action || 'today';
  const callerId = ctx.initData?.user?.id;
  if (!callerId) {
    throw new EndpointError('Unauthorized', { code: 'UNAUTHORIZED' });
  }
  const userId = Number(callerId);

  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!user || !user.pair_id) {
    if (action === 'archive') return { ok: true, items: [] };
    throw new EndpointError('Пользователь еще не состоит в паре', { code: 'NOT_PAIRED' });
  }

  const pair = await db.select().from(pairs).where(eq(pairs.id, user.pair_id)).get();
  if (!pair) {
    if (action === 'archive') return { ok: true, items: [] };
    throw new EndpointError('Пара не найдена', { code: 'PAIR_NOT_FOUND' });
  }

  const partnerId = pair.user1_id === user.id ? pair.user2_id : pair.user1_id;

  if (action === 'today') {
    let partner = null;
    if (partnerId) {
      partner = await db.select().from(users).where(eq(users.id, partnerId)).get();
    }

    const freeCount = (await db.$count(questions, eq(questions.pack_id, 'daily_free'))) || 160;
    const todayDay = toMoscowDateStr(Date.now());

    const loadCurrentState = async (idxOverride) => {
      const customQ = await db.select().from(customQuestions)
        .where(and(eq(customQuestions.pair_id, pair.id), eq(customQuestions.status, 'active')))
        .orderBy(asc(customQuestions.id))
        .get();

      let currentQ = null;
      if (customQ) {
        currentQ = {
          id: -customQ.id,
          pack_id: 'custom_secret',
          pack_title: '💌 Секретный вопрос от партнера',
          question_text: customQ.question_text,
          order_num: idxOverride,
          is_custom: true,
        };
      } else {
        // Check if a scheduled custom question is due today
        const dueScheduled = await db.select().from(customQuestions)
          .where(and(eq(customQuestions.pair_id, pair.id), eq(customQuestions.status, 'scheduled')))
          .orderBy(asc(customQuestions.id))
          .get();
        if (dueScheduled && (!dueScheduled.scheduled_for || dueScheduled.scheduled_for <= todayDay)) {
          await db.update(customQuestions)
            .set({ status: 'active' })
            .where(eq(customQuestions.id, dueScheduled.id))
            .run();
          return loadCurrentState(idxOverride);
        }

        const shuffled = getShuffledOrderNums(pair.id, freeCount);
        const effectiveIndex = shuffled[((idxOverride - 1) % shuffled.length + shuffled.length) % shuffled.length];
        let qRow = await db.select().from(questions)
          .where(and(eq(questions.pack_id, 'daily_free'), eq(questions.order_num, effectiveIndex)))
          .get();

        // Preserve an already-answered sequential question from today (e.g. after shuffle rollout)
        if (qRow && effectiveIndex !== idxOverride) {
          const shuffledAns = await db.select().from(answers)
            .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, qRow.id)))
            .get();
          if (!shuffledAns) {
            const legacyQ = await db.select().from(questions)
              .where(and(eq(questions.pack_id, 'daily_free'), eq(questions.order_num, idxOverride)))
              .get();
            if (legacyQ) {
              const legacyAns = await db.select().from(answers)
                .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, legacyQ.id)))
                .all();
              if (legacyAns.some((a) => toMoscowDateStr(a.created_at) === todayDay)) {
                qRow = legacyQ;
              }
            }
          }
        }

        if (!qRow) {
          qRow = await db.select().from(questions)
            .where(eq(questions.pack_id, 'daily_free'))
            .orderBy(asc(questions.order_num))
            .get();
        }

        if (qRow) {
          const packRow = await db.select().from(questionPacks).where(eq(questionPacks.id, qRow.pack_id)).get();
          currentQ = {
            id: qRow.id,
            pack_id: qRow.pack_id,
            question_text: qRow.question_text,
            order_num: qRow.order_num,
            pack_title: packRow?.title || 'Вопрос дня',
            pack_icon: packRow?.icon || 'Sparkles',
          };
        }
      }

      if (!currentQ) return null;

      const myRow = await db.select().from(answers)
        .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, currentQ.id), eq(answers.user_id, user.id)))
        .get();

      let partnerRow = null;
      if (partnerId) {
        partnerRow = await db.select().from(answers)
          .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, currentQ.id), eq(answers.user_id, partnerId)))
          .get();
      }

      return { customQ, currentQ, myRow, partnerRow };
    };

    let activeIndex = pair.current_question_index || 1;
    let state = await loadCurrentState(activeIndex);

    // Auto-advance to the next question if both partners already completed this question on an earlier day
    for (let step = 0; step < 5 && state && state.myRow && state.partnerRow; step++) {
      const latestTs = state.myRow.created_at > state.partnerRow.created_at
        ? state.myRow.created_at
        : state.partnerRow.created_at;
      const latestDay = toMoscowDateStr(latestTs);
      if (latestDay && latestDay < todayDay) {
        if (state.customQ) {
          await db.update(customQuestions)
            .set({ status: 'completed' })
            .where(eq(customQuestions.id, state.customQ.id))
            .run();
        } else {
          activeIndex += 1;
          await db.update(pairs)
            .set({ current_question_index: activeIndex })
            .where(eq(pairs.id, pair.id))
            .run();
        }
        state = await loadCurrentState(activeIndex);
      } else {
        break;
      }
    }

    if (!state || !state.currentQ) {
      throw new EndpointError('Вопросы не найдены', { code: 'NO_QUESTIONS' });
    }

    const currentQuestion = state.currentQ;
    const myAnswer = state.myRow ? state.myRow.answer_text : null;
    const partnerAnswered = Boolean(state.partnerRow);
    const isRevealed = Boolean(myAnswer && partnerAnswered);
    const partnerAnswer = isRevealed ? state.partnerRow.answer_text : null;

    const allPairAnswers = await db.select()
      .from(answers)
      .where(eq(answers.pair_id, pair.id))
      .all();
    const pairRecoveries = await db.select()
      .from(streakRecoveries)
      .where(eq(streakRecoveries.pair_id, pair.id))
      .all();
    const totalAnswered = new Set(allPairAnswers.map((a) => a.question_id)).size;
    const streakInfo = computeStreakStatus(allPairAnswers, user.id, partnerId, pairRecoveries);

    const scheduledCustom = await db.select().from(customQuestions)
      .where(and(
        eq(customQuestions.pair_id, pair.id),
        eq(customQuestions.status, 'scheduled'),
        eq(customQuestions.creator_user_id, user.id)
      ))
      .orderBy(asc(customQuestions.id))
      .get();

    return {
      ok: true,
      question: currentQuestion,
      myAnswer,
      partnerAnswered,
      partnerAnswer,
      isRevealed,
      partnerReaction: isRevealed ? (state.partnerRow?.reaction || null) : null,
      myReaction: isRevealed ? (state.myRow?.reaction || null) : null,
      myRating: isRevealed ? (state.myRow?.rating || null) : null,
      pendingCustomQuestion: scheduledCustom
        ? { questionText: scheduledCustom.question_text, scheduledFor: scheduledCustom.scheduled_for }
        : null,
      streak: streakInfo.streak,
      recoverableStreak: streakInfo.recoverableStreak,
      missedDaysCount: streakInfo.missedDays.length,
      recoveriesLeft: streakInfo.recoveriesLeft,
      frozenDays: streakInfo.frozenDays,
      daysTogether: calculateDaysTogether(pair),
      totalAnswered,
      partner,
      pairIndex: activeIndex,
    };
  }

  if (action === 'recover_streak') {
    if (!partnerId) {
      throw new EndpointError('Партнер еще не подключен', { code: 'NO_PARTNER' });
    }
    const allPairAnswers = await db.select()
      .from(answers)
      .where(eq(answers.pair_id, pair.id))
      .all();
    const pairRecoveries = await db.select()
      .from(streakRecoveries)
      .where(eq(streakRecoveries.pair_id, pair.id))
      .all();
    const status = computeStreakStatus(allPairAnswers, user.id, partnerId, pairRecoveries);

    if (status.streak > 0 || !status.missedDays.length || status.recoverableStreak < 1) {
      throw new EndpointError('Серия не требует восстановления или пропущено слишком много дней', { code: 'CANNOT_RECOVER' });
    }
    if (status.missedDays.length > status.recoveriesLeft) {
      throw new EndpointError('Недостаточно восстановлений в этом месяце', { code: 'NO_RECOVERIES_LEFT' });
    }

    const todayStr = toMoscowDateStr(Date.now());
    const monthKey = todayStr.slice(0, 7);
    const nowIso = new Date().toISOString();

    for (const dayStr of status.missedDays) {
      await db.insert(streakRecoveries).values({
        id: `${pair.id}_${dayStr}`,
        pair_id: pair.id,
        recovered_day: dayStr,
        month_key: monthKey,
        used_by_user_id: user.id,
        created_at: nowIso,
      }).onConflictDoNothing().run();
    }

    const newLeft = status.recoveriesLeft - status.missedDays.length;
    await sendTelegramNotification(
      partnerId,
      `🧊 <b>${escapeHtml(user.first_name)} восстановил(а) вашу серию (${status.recoverableStreak} дн.)!</b>\n\nИспользовано заморозок: ${status.missedDays.length}. Осталось в этом месяце: ${newLeft}/3 ❄️`,
      { inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]] }
    );

    return {
      ok: true,
      streak: status.recoverableStreak,
      recoveriesLeft: newLeft,
      frozenDays: [...status.frozenDays, ...status.missedDays],
    };
  }

  if (action === 'answer') {
    const questionId = input?.questionId;
    const answerText = input?.answerText?.trim();
    if (questionId === undefined || !answerText) {
      throw new EndpointError('Необходимо указать текст ответа', { code: 'EMPTY_ANSWER' });
    }
    if (answerText.length > 400) {
      throw new EndpointError('Ответ не должен превышать 400 символов', { code: 'ANSWER_TOO_LONG' });
    }

    const existing = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, Number(questionId)), eq(answers.user_id, user.id)))
      .get();

    let partnerAnswerRow = null;
    if (partnerId) {
      partnerAnswerRow = await db.select().from(answers)
        .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, Number(questionId)), eq(answers.user_id, partnerId)))
        .get();
    }

    if (existing && partnerAnswerRow) {
      throw new EndpointError('Нельзя изменить ответ после того, как оба ответили', { code: 'ALREADY_REVEALED' });
    }

    if (existing) {
      await db.update(answers)
        .set({ answer_text: answerText, created_at: new Date().toISOString() })
        .where(eq(answers.id, existing.id))
        .run();
    } else {
      await db.insert(answers).values({
        id: randomId('ans'),
        pair_id: pair.id,
        question_id: Number(questionId),
        user_id: user.id,
        answer_text: answerText,
        created_at: new Date().toISOString(),
      }).run();
    }

    const partnerAnswered = Boolean(partnerAnswerRow);
    const isRevealed = partnerAnswered;
    const isMatch = Boolean(
      isRevealed &&
      partnerAnswerRow.answer_text.trim().toLowerCase() === answerText.trim().toLowerCase()
    );

    if (partnerId) {
      const btn = { inline_keyboard: [[{ text: '✨ Смотреть результаты', web_app: { url: APP_URL } }]] };
      const safeName = escapeHtml(user.first_name);
      const safeAnswer = escapeHtml(answerText);
      if (isMatch) {
        const matchMsg = `💞 <b>100% СОВПАДЕНИЕ!</b> ❤️❤️❤️\n\nВы ответили абсолютно одинаково («${safeAnswer}»)! Настоящая телепатия 💖✨`;
        await sendTelegramNotification(partnerId, matchMsg, btn);
        await sendTelegramNotification(user.id, matchMsg, btn);
      } else if (isRevealed) {
        await sendTelegramNotification(
          partnerId,
          `✨ <b>Магия сработала!</b>\n\n${safeName} только что ответил(а) на вопрос дня! Оба ответа готовы — заходи смотреть результаты! 🥂`,
          btn
        );
        await sendTelegramNotification(
          user.id,
          `✨ <b>Оба ответа готовы!</b>\n\nВы оба ответили на вопрос дня! Заходи смотреть результаты! 🥂`,
          btn
        );
      } else if (!existing) {
        await sendTelegramNotification(
          partnerId,
          `🤫 <b>Твоя половинка уже ответила!</b>\n\n${safeName} оставил(а) свой тайный ответ. Напиши свой, чтобы сорвать замок и прочитать! 🔒`,
          { inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]] }
        );
      }
    }

    return {
      ok: true,
      myAnswer: answerText,
      partnerAnswered,
      isRevealed,
      isMatch,
      partnerAnswer: isRevealed ? partnerAnswerRow.answer_text : null,
    };
  }

  if (action === 'nudge') {
    if (!partnerId) {
      throw new EndpointError('Партнер еще не подключен', { code: 'NO_PARTNER' });
    }
    await sendTelegramNotification(
      partnerId,
      `💌 <b>${escapeHtml(user.first_name)} ждёт твоего ответа!</b>\n\nЗайди в Two Us и ответь на Вопрос Дня, чтобы вы оба увидели ответы друг друга 🔒✨`,
      { inline_keyboard: [[{ text: '✨ Ответить сейчас', web_app: { url: APP_URL } }]] }
    );
    return { ok: true, message: 'Напоминание отправлено партнеру!' };
  }

  if (action === 'marathon') {
    const activeCustom = await db.select().from(customQuestions)
      .where(and(eq(customQuestions.pair_id, pair.id), eq(customQuestions.status, 'active')))
      .orderBy(asc(customQuestions.id))
      .get();

    if (activeCustom) {
      await db.update(customQuestions)
        .set({ status: 'completed' })
        .where(eq(customQuestions.id, activeCustom.id))
        .run();
    } else {
      await db.update(pairs)
        .set({ current_question_index: (pair.current_question_index || 1) + 1 })
        .where(eq(pairs.id, pair.id))
        .run();
    }

    return { ok: true, message: 'Следующий вопрос успешно открыт!' };
  }

  if (action === 'react') {
    const questionId = Number(input?.questionId);
    const reaction = String(input?.reaction || '');
    if (!questionId || !ALLOWED_REACTIONS.includes(reaction)) {
      throw new EndpointError('Недопустимая реакция', { code: 'INVALID_REACTION' });
    }
    if (!partnerId) {
      throw new EndpointError('Партнер еще не подключен', { code: 'NO_PARTNER' });
    }

    const myAns = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, questionId), eq(answers.user_id, user.id)))
      .get();
    const partnerAns = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, questionId), eq(answers.user_id, partnerId)))
      .get();

    if (!myAns || !partnerAns) {
      throw new EndpointError('Реакция доступна только после раскрытия обоих ответов', { code: 'NOT_REVEALED' });
    }

    if (partnerAns.reaction === reaction) {
      return { ok: true, reaction, skipped: true };
    }

    if (partnerAns.reaction_msg_id) {
      await deleteTelegramMessage(partnerId, partnerAns.reaction_msg_id);
    }

    const sentMsgId = await sendTelegramNotification(
      partnerId,
      `✨ <b>${escapeHtml(user.first_name)} отреагировал(а) на твой ответ: ${reaction}</b>\n\nЗагляни в Two Us!`,
      { inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]] }
    );

    await db.update(answers)
      .set({ reaction, reaction_msg_id: sentMsgId })
      .where(eq(answers.id, partnerAns.id))
      .run();

    return { ok: true, reaction };
  }

  if (action === 'pack_spin') {
    const packId = String(input?.packId || '');
    if (!packId) throw new EndpointError('packId required', { code: 'BAD_REQUEST' });

    const packRow = await db.select().from(questionPacks).where(eq(questionPacks.id, packId)).get();
    const packQuestions = await db.select().from(questions)
      .where(eq(questions.pack_id, packId))
      .orderBy(asc(questions.order_num))
      .all();

    if (!packQuestions.length) {
      throw new EndpointError('Вопросы пака не найдены', { code: 'NO_QUESTIONS' });
    }

    const purchase = await db.select().from(purchases)
      .where(and(eq(purchases.pair_id, pair.id), eq(purchases.item_id, packId)))
      .get();

    const formatQ = (q) => ({
      id: q.id,
      pack_id: q.pack_id,
      pack_title: packRow?.title || 'Тематический пак',
      pack_icon: packRow?.icon || 'Sparkles',
      question_text: q.question_text,
      order_num: q.order_num,
    });

    if (!purchase) {
      const spinId = `${pair.id}_${packId}`;
      const existingSpin = await db.select().from(packSpins).where(eq(packSpins.id, spinId)).get();
      if (existingSpin) {
        const demoQ = packQuestions.find((q) => q.id === existingSpin.demo_question_id) || packQuestions[0];
        return {
          ok: true,
          isDemo: true,
          alreadySpun: true,
          allCompleted: false,
          question: formatQ(demoQ),
          reelItems: [],
        };
      }

      const chosenQ = packQuestions[Math.floor(Math.random() * packQuestions.length)];
      await db.insert(packSpins).values({
        id: spinId,
        pair_id: pair.id,
        pack_id: packId,
        demo_question_id: chosenQ.id,
        created_at: new Date().toISOString(),
      }).run();

      return {
        ok: true,
        isDemo: true,
        alreadySpun: false,
        allCompleted: false,
        question: formatQ(chosenQ),
        reelItems: buildReelItems(packQuestions, chosenQ),
      };
    }

    const pairAnswers = await db.select().from(answers).where(eq(answers.pair_id, pair.id)).all();
    const unanswered = packQuestions.filter((q) =>
      !pairAnswers.some((a) => a.question_id === q.id && a.user_id === user.id)
    );

    if (!unanswered.length) {
      return {
        ok: true,
        isDemo: false,
        alreadySpun: false,
        allCompleted: true,
        question: null,
        reelItems: [],
      };
    }

    const chosenQ = unanswered[Math.floor(Math.random() * unanswered.length)];
    return {
      ok: true,
      isDemo: false,
      alreadySpun: false,
      allCompleted: false,
      question: formatQ(chosenQ),
      reelItems: buildReelItems(packQuestions, chosenQ),
    };
  }

  if (action === 'pack_question') {
    const packId = String(input?.packId || '');
    if (!packId) throw new EndpointError('packId required', { code: 'BAD_REQUEST' });

    const purchase = await db.select().from(purchases)
      .where(and(eq(purchases.pair_id, pair.id), eq(purchases.item_id, packId)))
      .get();
    const spinId = `${pair.id}_${packId}`;
    const existingSpin = !purchase
      ? await db.select().from(packSpins).where(eq(packSpins.id, spinId)).get()
      : null;

    if (!purchase && !existingSpin) {
      throw new EndpointError('Этот пак ещё не открыт', { code: 'NOT_PURCHASED' });
    }

    const packRow = await db.select().from(questionPacks).where(eq(questionPacks.id, packId)).get();
    const packQuestions = await db.select().from(questions)
      .where(eq(questions.pack_id, packId))
      .orderBy(asc(questions.order_num))
      .all();

    if (!packQuestions.length) {
      throw new EndpointError('Вопросы пака не найдены', { code: 'NO_QUESTIONS' });
    }

    const pairAnswers = await db.select().from(answers).where(eq(answers.pair_id, pair.id)).all();
    let targetQ = null;
    const requestedOrder = Number(input?.orderNum || 0);

    if (!purchase && existingSpin) {
      targetQ = packQuestions.find((q) => q.id === existingSpin.demo_question_id) || packQuestions[0];
    } else if (requestedOrder >= 1 && requestedOrder <= packQuestions.length) {
      targetQ = packQuestions[requestedOrder - 1];
    } else {
      targetQ = packQuestions.find((q) =>
        !pairAnswers.some((a) => a.question_id === q.id && a.user_id === user.id)
      ) || packQuestions[0];
    }

    const myAns = pairAnswers.find((a) => a.question_id === targetQ.id && a.user_id === user.id);
    const partnerAns = partnerId
      ? pairAnswers.find((a) => a.question_id === targetQ.id && a.user_id === partnerId)
      : null;

    const myAnswer = myAns ? myAns.answer_text : null;
    const partnerAnswered = Boolean(partnerAns);
    const isRevealed = Boolean(myAnswer && partnerAnswered);

    return {
      ok: true,
      question: {
        id: targetQ.id,
        pack_id: targetQ.pack_id,
        pack_title: packRow?.title || 'Тематический пак',
        pack_icon: packRow?.icon || 'Sparkles',
        question_text: targetQ.question_text,
        order_num: targetQ.order_num,
      },
      totalInPack: packQuestions.length,
      isPurchased: Boolean(purchase),
      myAnswer,
      partnerAnswered,
      isRevealed,
      partnerAnswer: isRevealed ? partnerAns.answer_text : null,
      partnerReaction: isRevealed ? (partnerAns.reaction || null) : null,
      myReaction: isRevealed ? (myAns?.reaction || null) : null,
    };
  }

  if (action === 'rate') {
    const questionId = Number(input?.questionId);
    const rating = Number(input?.rating);
    if (!questionId || !Number.isInteger(rating) || rating < 1 || rating > 10) {
      throw new EndpointError('Оценка должна быть от 1 до 10', { code: 'INVALID_RATING' });
    }
    const myAns = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, questionId), eq(answers.user_id, user.id)))
      .get();
    const partnerAns = partnerId
      ? await db.select().from(answers)
          .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, questionId), eq(answers.user_id, partnerId)))
          .get()
      : null;
    if (!myAns || !partnerAns) {
      throw new EndpointError('Оценить вопрос можно после раскрытия обоих ответов', { code: 'NOT_REVEALED' });
    }
    await db.update(answers).set({ rating }).where(eq(answers.id, myAns.id)).run();
    return { ok: true, rating };
  }

  if (action === 'custom') {
    const questionText = input?.questionText?.trim();
    if (!questionText) {
      throw new EndpointError('Вопрос не может быть пустым', { code: 'EMPTY_QUESTION' });
    }
    if (questionText.length > 200) {
      throw new EndpointError('Вопрос не должен превышать 200 символов', { code: 'QUESTION_TOO_LONG' });
    }

    // Check if today's question already has at least one answer from either partner
    const todayStr = toMoscowDateStr(Date.now());
    const pairAnswersToday = (await db.select().from(answers).where(eq(answers.pair_id, pair.id)).all())
      .filter((a) => toMoscowDateStr(a.created_at) === todayStr);
    const hasAnyAnswerToday = pairAnswersToday.length > 0;
    const tomorrowStr = getTomorrowMoscowDateStr(Date.now());

    await db.insert(customQuestions).values({
      pair_id: pair.id,
      creator_user_id: user.id,
      question_text: questionText,
      status: hasAnyAnswerToday ? 'scheduled' : 'active',
      scheduled_for: hasAnyAnswerToday ? tomorrowStr : null,
      created_at: new Date().toISOString(),
    }).run();

    if (partnerId && !hasAnyAnswerToday) {
      await sendTelegramNotification(
        partnerId,
        `💌 <b>Секретный вопрос!</b>\n\n${escapeHtml(user.first_name)} задал(а) тебе личный вопрос со слепым ответом! Зайди в приложение, чтобы ответить 🔒`,
        { inline_keyboard: [[{ text: '💌 Ответить на вопрос', web_app: { url: APP_URL } }]] }
      );
    }

    return {
      ok: true,
      scheduledFor: hasAnyAnswerToday ? tomorrowStr : null,
      message: hasAnyAnswerToday
        ? 'Вопрос запланирован на завтра — появится после полуночи по МСК!'
        : 'Секретный вопрос уже появился как сегодняшний вопрос дня!',
    };
  }

  if (action === 'archive') {
    const search = (input?.q || '').trim().toLowerCase();
    const packFilter = input?.pack || 'all';

    const pairAnswers = await db.select().from(answers).where(eq(answers.pair_id, pair.id)).all();
    if (!pairAnswers.length) return { ok: true, items: [] };

    const allQuestions = await db.select().from(questions).all();
    const allPacks = await db.select().from(questionPacks).all();
    const allCustom = await db.select().from(customQuestions).where(eq(customQuestions.pair_id, pair.id)).all();

    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const cMap = new Map(allCustom.map((cq) => [-cq.id, cq]));
    const pMap = new Map(allPacks.map((p) => [p.id, p]));
    const grouped = new Map();

    for (const ans of pairAnswers) {
      let qTitle = '';
      let packId = '';
      let packTitle = '';
      let packIcon = 'Sparkles';
      let orderNum = null;

      if (ans.question_id < 0) {
        const cq = cMap.get(ans.question_id);
        if (!cq) continue;
        qTitle = cq.question_text;
        packId = 'custom_secret';
        packTitle = '💌 Секретный вопрос';
        packIcon = 'Lock';
      } else {
        const q = qMap.get(ans.question_id);
        if (!q) continue;
        const p = pMap.get(q.pack_id);
        qTitle = q.question_text;
        packId = q.pack_id;
        packTitle = p?.title || 'Вопрос дня';
        packIcon = p?.icon || 'Sparkles';
        orderNum = q.order_num;
      }

      if (!grouped.has(ans.question_id)) {
        grouped.set(ans.question_id, {
          question_id: ans.question_id,
          pack_id: packId,
          question_text: qTitle,
          pack_title: packTitle,
          pack_icon: packIcon,
          order_num: orderNum,
          my_answer: null,
          my_answer_date: null,
          partner_answer: null,
          partner_answer_date: null,
          latest_date: ans.created_at,
        });
      }
      const entry = grouped.get(ans.question_id);
      if (ans.user_id === user.id) {
        entry.my_answer = ans.answer_text;
        entry.my_answer_date = ans.created_at;
      } else if (ans.user_id === partnerId) {
        entry.partner_answer = ans.answer_text;
        entry.partner_answer_date = ans.created_at;
      }
      if (ans.created_at > entry.latest_date) {
        entry.latest_date = ans.created_at;
      }
    }

    let items = Array.from(grouped.values()).sort((a, b) =>
      b.latest_date.localeCompare(a.latest_date)
    );

    if (packFilter && packFilter !== 'all') {
      items = items.filter((item) => item.pack_id === packFilter);
    }
    if (search) {
      items = items.filter((item) =>
        item.question_text?.toLowerCase().includes(search) ||
        item.my_answer?.toLowerCase().includes(search) ||
        item.partner_answer?.toLowerCase().includes(search)
      );
    }

    return { ok: true, items };
  }

  throw new EndpointError('Unknown questions action', { code: 'UNKNOWN_ACTION' });
}
