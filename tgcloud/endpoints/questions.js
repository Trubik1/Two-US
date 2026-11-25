import { EndpointError } from 'sdk';
import { db, eq, and, asc, desc } from 'sdk/db';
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

      const qRow = await db.get(
        `SELECT q.id, q.pack_id, q.question_text, q.order_num, p.title as pack_title, p.icon as pack_icon
         FROM questions q
         JOIN question_packs p ON q.pack_id = p.id
         WHERE q.pack_id = 'daily_free' AND q.order_num = ?`,
        [effectiveIndex]
      );

      currentQuestion = qRow || await db.get(
        `SELECT q.id, q.pack_id, q.question_text, q.order_num, p.title as pack_title, p.icon as pack_icon
         FROM questions q
         JOIN question_packs p ON q.pack_id = p.id
         WHERE q.pack_id = 'daily_free'
         ORDER BY q.order_num ASC LIMIT 1`
      );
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

    const totalRes = await db.get(
      `SELECT COUNT(DISTINCT question_id) as count FROM answers WHERE pair_id = ?`,
      [pair.id]
    );

    return {
      ok: true,
      question: currentQuestion,
      myAnswer,
      partnerAnswered,
      partnerAnswer,
      isRevealed,
      daysTogether: calculateDaysTogether(pair),
      totalAnswered: totalRes?.count || 0,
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

    let partnerAnswerRow = null;
    if (partnerId) {
      partnerAnswerRow = await db.select().from(answers)
        .where(and(eq(answers.pair_id, pair.id), eq(answers.question_id, Number(questionId)), eq(answers.user_id, partnerId)))
        .get();
    }

    const partnerAnswered = Boolean(partnerAnswerRow);
    const isRevealed = partnerAnswered;

    if (partnerId) {
      const btn = { inline_keyboard: [[{ text: '✨ Открыть Two Us', web_app: { url: APP_URL } }]] };
      if (isRevealed) {
        await sendTelegramNotification(
          partnerId,
          `✨ <b>Магия сработала!</b>\n\n${user.first_name} только что ответил(а) на вопрос дня! Блюр снят — заходи прочитать ответы друг друга! 🥂`,
          btn
        );
      } else {
        await sendTelegramNotification(
          partnerId,
          `🤫 <b>Твоя половинка уже ответила!</b>\n\n${user.first_name} оставил(а) свой тайный ответ. Напиши свой, чтобы сорвать замок и прочитать! 🔒`,
          btn
        );
      }
    }

    return {
      ok: true,
      myAnswer: answerText,
      partnerAnswered,
      isRevealed,
      partnerAnswer: isRevealed ? partnerAnswerRow.answer_text : null,
    };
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

    const rows = await db.all(
      `SELECT 
        q.id as question_id,
        q.pack_id,
        q.question_text,
        p.title as pack_title,
        p.icon as pack_icon,
        a1.answer_text as my_answer,
        a1.created_at as my_answer_date,
        a2.answer_text as partner_answer,
        a2.created_at as partner_answer_date
      FROM questions q
      JOIN question_packs p ON q.pack_id = p.id
      LEFT JOIN answers a1 ON a1.question_id = q.id AND a1.pair_id = ? AND a1.user_id = ?
      LEFT JOIN answers a2 ON a2.question_id = q.id AND a2.pair_id = ? AND a2.user_id = ?
      WHERE a1.id IS NOT NULL OR a2.id IS NOT NULL
      ORDER BY COALESCE(a1.created_at, a2.created_at) DESC`,
      [pair.id, user.id, pair.id, partnerId || -1]
    );

    let filtered = rows || [];
    if (packFilter && packFilter !== 'all') {
      filtered = filtered.filter((item) => item.pack_id === packFilter);
    }
    if (search) {
      filtered = filtered.filter((item) =>
        item.question_text?.toLowerCase().includes(search) ||
        item.my_answer?.toLowerCase().includes(search) ||
        item.partner_answer?.toLowerCase().includes(search)
      );
    }

    return { ok: true, items: filtered };
  }

  throw new EndpointError('Unknown questions action', { code: 'UNKNOWN_ACTION' });
}
