import { EndpointError } from 'sdk';
import { db, eq, and, asc } from 'sdk/db';
import { users, pairs, questions, questionPacks, answers, customQuestions } from '../schema.js';
import { ensureSeeded } from '../lib/seed.js';
import { APP_URL, calculateDaysTogether, randomId, sendTelegramNotification } from '../lib/helpers.js';

export default async function (input, ctx) {
  await ensureSeeded();

  const action = input?.action || 'today';
  const callerId = ctx.initData?.user?.id || input?.userId;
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

    const customQ = await db.select().from(customQuestions)
      .where(and(eq(customQuestions.pair_id, pair.id), eq(customQuestions.status, 'active')))
      .orderBy(asc(customQuestions.id))
      .get();

    let currentQuestion = null;

    if (customQ) {
      currentQuestion = {
        id: -customQ.id,
        pack_id: 'custom_secret',
        pack_title: '💌 Секретный вопрос от партнера',
        question_text: customQ.question_text,
        order_num: pair.current_question_index || 1,
        is_custom: true,
      };
    } else {
      const freeCount = (await db.$count(questions, eq(questions.pack_id, 'daily_free'))) || 160;
      const effectiveIndex = (((pair.current_question_index || 1) - 1) % freeCount) + 1;

      let qRow = await db.select().from(questions)
        .where(and(eq(questions.pack_id, 'daily_free'), eq(questions.order_num, effectiveIndex)))
        .get();

      if (!qRow) {
        qRow = await db.select().from(questions)
          .where(eq(questions.pack_id, 'daily_free'))
          .orderBy(asc(questions.order_num))
          .get();
      }

      if (qRow) {
        const packRow = await db.select().from(questionPacks).where(eq(questionPacks.id, qRow.pack_id)).get();
        currentQuestion = {
          id: qRow.id,
          pack_id: qRow.pack_id,
          question_text: qRow.question_text,
          order_num: qRow.order_num,
          pack_title: packRow?.title || 'Вопрос дня',
          pack_icon: packRow?.icon || 'Sparkles',
        };
      }
    }

    if (!currentQuestion) {
      throw new EndpointError('Вопросы не найдены', { code: 'NO_QUESTIONS' });
    }

    const myAnswerRow = await db.select().from(answers)
      .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, currentQuestion.id), eq(answers.user_id, user.id)))
      .get();

    let partnerAnswerRow = null;
    if (partnerId) {
      partnerAnswerRow = await db.select().from(answers)
        .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, currentQuestion.id), eq(answers.user_id, partnerId)))
        .get();
    }

    const myAnswer = myAnswerRow ? myAnswerRow.answer_text : null;
    const partnerAnswered = Boolean(partnerAnswerRow);
    const isRevealed = Boolean(myAnswer && partnerAnswered);
    const partnerAnswer = isRevealed ? partnerAnswerRow.answer_text : null;

    const allPairAnswers = await db.select({ question_id: answers.question_id })
      .from(answers)
      .where(eq(answers.pair_id, pair.id))
      .all();
    const totalAnswered = new Set(allPairAnswers.map((a) => a.question_id)).size;

    return {
      ok: true,
      question: currentQuestion,
      myAnswer,
      partnerAnswered,
      partnerAnswer,
      isRevealed,
      daysTogether: calculateDaysTogether(pair),
      totalAnswered,
      partner,
      pairIndex: pair.current_question_index || 1,
    };
  }

  if (action === 'answer') {
    const questionId = input?.questionId;
    const answerText = input?.answerText?.trim();
    if (questionId === undefined || !answerText) {
      throw new EndpointError('Необходимо указать текст ответа', { code: 'EMPTY_ANSWER' });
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
      if (isMatch) {
        const matchMsg = `💞 <b>100% СОВПАДЕНИЕ!</b> ❤️❤️❤️\n\nВы ответили абсолютно одинаково («${answerText}»)! Настоящая телепатия 💖✨`;
        await sendTelegramNotification(partnerId, matchMsg, btn);
        await sendTelegramNotification(user.id, matchMsg, btn);
      } else if (isRevealed) {
        await sendTelegramNotification(
          partnerId,
          `✨ <b>Магия сработала!</b>\n\n${user.first_name} только что ответил(а) на вопрос дня! Оба ответа готовы — заходи смотреть результаты! 🥂`,
          btn
        );
        await sendTelegramNotification(
          user.id,
          `✨ <b>Оба ответа готовы!</b>\n\nВы оба ответили на вопрос дня! Заходи смотреть результаты! 🥂`,
          btn
        );
      } else {
        await sendTelegramNotification(
          partnerId,
          `🤫 <b>Твоя половинка уже ответила!</b>\n\n${user.first_name} оставил(а) свой тайный ответ. Напиши свой, чтобы сорвать замок и прочитать! 🔒`,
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
      `💌 <b>${user.first_name} ждёт твоего ответа!</b>\n\nЗайди в Two Us и ответь на Вопрос Дня, чтобы вы оба увидели ответы друг друга 🔒✨`,
      { inline_keyboard: [[{ text: '✨ Ответить сейчас', web_app: { url: APP_URL } }]] }
    );
    return { ok: true, message: 'Напоминание отправлено партнеру!' };
  }

  if (action === 'marathon') {
    await db.update(pairs)
      .set({ current_question_index: (pair.current_question_index || 1) + 1 })
      .where(eq(pairs.id, pair.id))
      .run();

    return { ok: true, message: 'Следующий вопрос успешно открыт!' };
  }

  if (action === 'custom') {
    const questionText = input?.questionText?.trim();
    if (!questionText) {
      throw new EndpointError('Вопрос не может быть пустым', { code: 'EMPTY_QUESTION' });
    }

    await db.insert(customQuestions).values({
      pair_id: pair.id,
      creator_user_id: user.id,
      question_text: questionText,
      status: 'active',
      created_at: new Date().toISOString(),
    }).run();

    if (partnerId) {
      await sendTelegramNotification(
        partnerId,
        `💌 <b>Секретный вопрос!</b>\n\n${user.first_name} задал(а) тебе личный вопрос со слепым ответом! Зайди в приложение, чтобы ответить 🔒`,
        { inline_keyboard: [[{ text: '💌 Ответить на вопрос', web_app: { url: APP_URL } }]] }
      );
    }

    return { ok: true, message: 'Секретный вопрос отправлен!' };
  }

  if (action === 'archive') {
    const search = (input?.q || '').trim().toLowerCase();
    const packFilter = input?.pack || 'all';

    const pairAnswers = await db.select().from(answers).where(eq(answers.pair_id, pair.id)).all();
    if (!pairAnswers.length) return { ok: true, items: [] };

    const allQuestions = await db.select().from(questions).all();
    const allPacks = await db.select().from(questionPacks).all();

    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const pMap = new Map(allPacks.map((p) => [p.id, p]));
    const grouped = new Map();

    for (const ans of pairAnswers) {
      const q = qMap.get(ans.question_id);
      if (!q) continue;
      const p = pMap.get(q.pack_id);
      if (!grouped.has(ans.question_id)) {
        grouped.set(ans.question_id, {
          question_id: q.id,
          pack_id: q.pack_id,
          question_text: q.question_text,
          pack_title: p?.title || 'Вопрос дня',
          pack_icon: p?.icon || 'Sparkles',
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
