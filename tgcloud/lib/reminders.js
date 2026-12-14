import { db, eq } from 'sdk/db';
import { users, pairs, answers, streakRecoveries } from '../schema.js';
import {
  APP_URL,
  computeStreak,
  escapeHtml,
  getMoscowHour,
  sendTelegramNotification,
  toMoscowDateStr,
} from './helpers.js';

export async function runScheduledReminders(nowMs = Date.now()) {
  const todayStr = toMoscowDateStr(nowMs);
  const moscowHour = getMoscowHour(nowMs);

  const allUsers = await db.select().from(users).all();
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const allPairs = await db.select().from(pairs).all();
  const allAnswers = await db.select().from(answers).all();
  const allRecoveries = await db.select().from(streakRecoveries).all();

  const answersByPair = new Map();
  for (const a of allAnswers) {
    if (!answersByPair.has(a.pair_id)) answersByPair.set(a.pair_id, []);
    answersByPair.get(a.pair_id).push(a);
  }

  const recoveriesByPair = new Map();
  for (const r of allRecoveries) {
    if (!recoveriesByPair.has(r.pair_id)) recoveriesByPair.set(r.pair_id, []);
    if (r.recovered_day) recoveriesByPair.get(r.pair_id).push(r.recovered_day);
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

    // Rule B: 13:00, 17:00 & 19:00 MSK when nobody answered today
    if (!u1Answered && !u2Answered && (moscowHour === 13 || moscowHour === 17 || moscowHour === 19)) {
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
        const recoveryDays = recoveriesByPair.get(p.id) || [];
        const streak = computeStreak(pairAnswers, p.user1_id, p.user2_id, nowMs, recoveryDays);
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
